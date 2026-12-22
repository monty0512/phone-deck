# Phone Deck on Mac and Linux: what agent.ps1 and native-windows.cs do on Windows.
# With --serve the installed Phone Deck asks it for things, one line of JSON at a time. Otherwise the phone hands it
# out after `curl <phone>/<code> | sh`: it installs nothing, lives in that Terminal window and ends with it.
# Only what every Mac and nearly every Linux already has: Perl with its own modules, and curl.
use strict;
use warnings;
no warnings 'once';
use POSIX ();
use IO::Handle;
use IO::Socket::INET;
use IPC::Open2;
use File::Basename qw(basename dirname);
use File::Path qw(make_path);
use File::Temp ();
use Time::HiRes qw(time sleep);
use MIME::Base64 qw(encode_base64 decode_base64);
use Digest::SHA qw(sha1_hex);
use JSON::PP ();

# The phone fills these in for this one connection.
my %link = (host => '@@HOST@@', port => '@@PORT@@', pin => '@@PUBPIN@@', key => '@@KEY@@', lang => '@@LANG@@');
my %say = (connected => '@@MSG_CONNECTED@@', settings => '@@MSG_SETTINGS@@', close => '@@MSG_CLOSE@@', bye => '@@MSG_BYE@@', lost => '@@MSG_LOST@@');

my $mac = $^O eq 'darwin';
my $home = $ENV{HOME} || (getpwuid($<))[7] || '/';
$ENV{LC_NUMERIC} = 'C';
# Started with the system, the PATH is short: where people's own programs usually are.
$ENV{PATH} = join ':', ($ENV{PATH} || '/usr/bin:/bin'), "$home/.local/bin", '/opt/homebrew/bin', '/usr/local/bin', '/usr/sbin', '/sbin';
my $json = JSON::PP->new->ascii->canonical->allow_nonref;
my $reader = JSON::PP->new->utf8->allow_nonref;
my $main = $$;
my @kids;
$SIG{PIPE} = 'IGNORE';

sub yes { $_[0] ? JSON::PP::true : JSON::PP::false }
sub bytes { my $s = defined $_[0] ? "$_[0]" : ''; utf8::encode($s) if utf8::is_utf8($s); $s }
sub text { my $s = defined $_[0] ? $_[0] : ''; utf8::decode($s) unless utf8::is_utf8($s); $s }
sub now_ms { int(time * 1000) }
sub most { my $m = shift; for (@_) { $m = $_ if $_ > $m } $m }
sub least { my $m = shift; for (@_) { $m = $_ if $_ < $m } $m }
sub slurp { my ($f, $max) = @_; open(my $h, '<:raw', $f) or return undef; local $/ = $max ? \$max : undef; my $d = <$h>; close $h; defined $d ? $d : '' }
sub line_of { my $d = slurp($_[0]); return undef unless defined $d; $d =~ s/\s+$//; $d }

my %where;
sub have {
    my $p = shift;
    return $where{$p} if exists $where{$p};
    for (split /:/, $ENV{PATH}) { return $where{$p} = "$_/$p" if -x "$_/$p" && !-d _ }
    $where{$p} = '';
}

# Runs a program without a shell and gives what it wrote, or undef if it failed or took too long.
sub run {
    my ($secs, @c) = @_;
    return undef unless $c[0] =~ m{/} || have($c[0]);
    @c = map { bytes($_) } @c;
    my $pid = open(my $h, '-|');
    return undef unless defined $pid;
    if (!$pid) {
        $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP ALRM);
        open STDIN, '<', '/dev/null'; open STDERR, '>', '/dev/null';
        exec { $c[0] } @c or POSIX::_exit(127);
    }
    my $out = '';
    my $ok = eval {
        local $SIG{ALRM} = sub { die "late\n" };
        Time::HiRes::alarm($secs);
        my $n;
        while ($n = sysread($h, $out, 65536, length $out)) { }
        Time::HiRes::alarm(0);
        1;
    };
    Time::HiRes::alarm(0);
    kill 'KILL', $pid unless $ok;
    close $h;
    $ok && $? == 0 ? $out : undef;
}
sub works { defined run(@_) }

# Gives text to a program that takes it from its input. What it writes is not kept.
sub feed {
    my ($data, @c) = @_;
    return 0 unless have($c[0]);
    my $pid = open(my $h, '|-');
    return 0 unless defined $pid;
    if (!$pid) {
        $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP);
        open STDOUT, '>', '/dev/null'; open STDERR, '>', '/dev/null';
        exec { $c[0] } @c or POSIX::_exit(127);
    }
    binmode $h;
    print $h $data;
    close($h) ? 1 : 0;
}

# Starts a program that goes on by itself.
sub launch {
    my @c = map { bytes($_) } @_;
    return 0 unless $c[0] =~ m{/} || have($c[0]);
    my $pid = fork;
    return 0 unless defined $pid;
    if (!$pid) {
        POSIX::setsid();
        POSIX::_exit(0) if fork;
        $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP CHLD);
        chdir $home;
        open STDIN, '<', '/dev/null'; open STDOUT, '>', '/dev/null'; open STDERR, '>', '/dev/null';
        exec { $c[0] } @c or POSIX::_exit(127);
    }
    waitpid $pid, 0;
    1;
}

# Slow work beside everything else: its answer is collected when it is ready.
my @jobs;
sub job {
    my ($id, $do) = @_;
    pipe(my $r, my $w) or return;
    my $pid = fork;
    return unless defined $pid;
    if (!$pid) {
        close $r;
        $SIG{$_} = 'DEFAULT' for qw(INT TERM HUP);
        my $a = eval { $do->() };
        binmode $w; print $w $json->encode($a || { problem => 'failed', ok => yes(0) }); close $w;
        POSIX::_exit(0);
    }
    close $w; $r->blocking(0);
    push @kids, $pid;
    push @jobs, { id => $id, pid => $pid, from => $r, got => '' };
}
sub finished {
    my (@done, @left);
    for my $j (@jobs) {
        my $n;
        while ($n = sysread($j->{from}, $j->{got}, 65536, length $j->{got})) { }
        # undef: nothing more yet; 0: it ended.
        if (!defined $n) { push @left, $j; next }
        close $j->{from}; waitpid $j->{pid}, 0;
        @kids = grep { $_ != $j->{pid} } @kids;
        push @done, { id => $j->{id}, result => (eval { $reader->decode($j->{got}) } || { problem => 'failed', ok => yes(0) }) };
    }
    @jobs = @left;
    @done;
}

sub osa { my ($secs, @lines) = @_; my $o = run($secs, 'osascript', map { ('-e', $_) } @lines); return undef unless defined $o; $o =~ s/\n$//; text($o) }

# ---- What does not change ----
sub host_name {
    my $n = $mac ? run(3, 'scutil', '--get', 'ComputerName') : undef;
    $n = (POSIX::uname())[1] unless defined $n && $n =~ /\S/;
    $n =~ s/\s+$//; $n =~ s/\.(local|lan|home)$//i;
    text($n);
}
sub os_name {
    if ($mac) { my $v = run(3, 'sw_vers', '-productVersion') || ''; $v =~ s/\s+$//; return "macOS $v" }
    my $t = slurp('/etc/os-release') || '';
    $t =~ /^PRETTY_NAME="?([^"\n]+)/m ? text($1) : 'Linux';
}
sub cpu_name {
    my $n = $mac ? run(3, 'sysctl', '-n', 'machdep.cpu.brand_string') : ((slurp('/proc/cpuinfo') || '') =~ /^(?:model name|Model)\s*:\s*(.+)$/m ? $1 : '');
    $n = '' unless defined $n;
    $n =~ s/\(R\)|\(TM\)|\d+-Core Processor|CPU @.*$//g; $n =~ s/^\s+|\s+$//g;
    $n || 'CPU';
}
my ($hostName, $osName, $cpuName);
my $cores = $mac ? (run(3, 'sysctl', '-n', 'hw.logicalcpu') || 1) + 0 : 1;
my $memTotal = $mac ? (run(3, 'sysctl', '-n', 'hw.memsize') || 0) + 0 : 0;
my $page = POSIX::sysconf(POSIX::_SC_PAGESIZE()) || 4096;

# ---- Readings ----
my @lastCores;
sub linux_cores {
    my (@pct, @now);
    for (split /\n/, slurp('/proc/stat') || '') {
        next unless /^cpu\d+\s+(.+)/;
        my @f = split ' ', $1;
        my $all = 0; $all += $_ for @f[0 .. least(7, $#f)];
        my $idle = $f[3] + ($f[4] || 0);
        my $b = $lastCores[@now];
        push @pct, $b && $all > $b->[0] ? most(0, least(100, 100 * (1 - ($idle - $b->[1]) / ($all - $b->[0])))) : 0;
        push @now, [$all, $idle];
    }
    @lastCores = @now;
    @pct;
}

sub mem {
    if ($mac) {
        my $v = run(3, 'vm_stat') || '';
        my $size = $v =~ /page size of (\d+)/ ? $1 : 4096;
        my $p = sub { $v =~ /^\Q$_[0]\E:\s+(\d+)/m ? $1 : 0 };
        # As Activity Monitor counts it: the apps' own, what the system keeps in place, and what is compressed.
        my $used = ($p->('Anonymous pages') - $p->('Pages purgeable') + $p->('Pages wired down') + $p->('Pages occupied by compressor')) * $size;
        return { used => most(0, $used), total => $memTotal };
    }
    my $m = slurp('/proc/meminfo') || '';
    my $total = $m =~ /^MemTotal:\s+(\d+)/m ? $1 * 1024 : 0;
    my $free = 0;
    if ($m =~ /^MemAvailable:\s+(\d+)/m) { $free = $1 * 1024 }
    else { $free += $1 * 1024 while $m =~ /^(?:MemFree|Buffers|Cached):\s+(\d+)/mg }
    { used => $total - $free, total => $total };
}

sub uptime {
    if ($mac) { return (run(3, 'sysctl', '-n', 'kern.boottime') || '') =~ /sec = (\d+)/ ? int(time - $1) : 0 }
    (slurp('/proc/uptime') || '0') =~ /^(\d+)/ ? $1 + 0 : 0;
}

my $lastNet;
sub net {
    my ($down, $up, $found) = (0, 0, 0);
    if ($mac) {
        my $if = (run(3, 'route', '-n', 'get', 'default') || '') =~ /interface:\s*(\S+)/ ? $1 : return undef;
        for (split /\n/, run(3, 'netstat', '-ibn', '-I', $if) || '') {
            my @f = split ' ';
            next unless @f > 9 && $f[2] =~ /^<Link/;
            ($down, $up, $found) = ($f[-5], $f[-2], 1);
            last;
        }
    } else {
        my %out = map { (split)[0, 0] } grep { (split)[1] eq '00000000' } split /\n/, slurp('/proc/net/route') || '';
        for (split /\n/, slurp('/proc/net/dev') || '') {
            next unless /^\s*(\S+?):\s*(.+)/ && $out{$1};
            my @f = split ' ', $2;
            $down += $f[0]; $up += $f[8]; $found = 1;
        }
    }
    return undef unless $found;
    my ($at, $b) = (time, $lastNet);
    $lastNet = { down => $down, up => $up, at => $at };
    return undef unless $b && $at > $b->{at};
    { down => most(0, ($down - $b->{down}) / ($at - $b->{at})), up => most(0, ($up - $b->{up}) / ($at - $b->{at})) };
}

sub disks {
    my (@list, %seen);
    for (split /\n/, run(5, 'df', '-Pk') || '') {
        next unless /^(\S.*?)\s+(\d+)\s+(\d+)\s+(\d+)\s+\d+%\s+(\/.*)$/;
        my ($dev, $total, $used, $free, $mount) = ($1, $2 * 1024, $3 * 1024, $4 * 1024, $5);
        next if $total < 1e9 || $dev !~ m{^(/dev/|\w+/|overlay)} || $dev =~ m{^/dev/loop} || $mount =~ m{^/(boot|snap|run|System|private|nix/store|var/lib/docker|etc)(/|$)};
        next if $dev eq 'overlay' && $mount ne '/';
        next if $seen{$dev}++;
        # On a Mac the start-up disk is shared by several volumes: what is not free is used.
        $used = $total - $free if $mac;
        push @list, { name => text($mount eq '/' ? '/' : basename($mount)), used => $used, total => $total };
    }
    \@list;
}

my $boot = !$mac && (slurp('/proc/stat') || '') =~ /^btime (\d+)/m ? $1 : 0;
my $tick = POSIX::sysconf(POSIX::_SC_CLK_TCK()) || 100;
my %months = do { my $i = 0; map { ($_, $i++) } qw(Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec) };
# Every process: pid, name, seconds of CPU so far, memory and when it started.
sub raw_procs {
    my @list;
    if ($mac) {
        for (split /\n/, run(5, 'env', 'LC_ALL=C', 'ps', '-axo', 'pid=,rss=,time=,lstart=,comm=') || '') {
            next unless /^\s*(\d+)\s+(\d+)\s+([\d:.-]+)\s+\w+\s+(\w+)\s+(\d+)\s+(\d+):(\d+):(\d+)\s+(\d{4})\s+(.+?)\s*$/;
            my ($pid, $rss, $cpu, $mon, $day, $h, $m, $s, $y, $comm) = ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);
            my $secs = 0; $secs = $secs * 60 + $_ for split /:/, $cpu;
            push @list, { pid => $pid + 0, name => text(basename($comm)), secs => $secs, mem => $rss * 1024, started => POSIX::mktime($s, $m, $h, $day, $months{$mon} || 0, $y - 1900, 0, 0, -1) * 1000 };
        }
        return @list;
    }
    opendir(my $d, '/proc') or return;
    for my $pid (grep { /^\d+$/ } readdir $d) {
        my $t = slurp("/proc/$pid/stat");
        next unless $t && $t =~ /^\d+ \((.*)\) (.+)$/s;
        my ($name, @f) = ($1, split ' ', $2);
        # Parts of the system itself, without memory of their own.
        next unless $f[21];
        push @list, { pid => $pid + 0, name => text($name), secs => ($f[11] + $f[12]) / $tick, mem => $f[21] * $page, started => int(($boot + $f[19] / $tick) * 1000) };
    }
    @list;
}

my (%lastProcs, $lastProcsAt, @allProcs, $macCpu);
sub procs {
    my $at = time;
    my $secs = $lastProcsAt ? $at - $lastProcsAt : 0;
    my (%now, @list, $sum);
    $sum = 0;
    for my $p (raw_procs()) {
        my $b = $lastProcs{$p->{pid}};
        my $share = $b && $b->[1] == $p->{started} && $secs > 0 ? most(0, 100 * ($p->{secs} - $b->[0]) / $secs / $cores) : 0;
        $now{$p->{pid}} = [$p->{secs}, $p->{started}];
        $sum += $share;
        push @list, { pid => $p->{pid}, name => $p->{name}, cpu => $share, mem => $p->{mem}, started => $p->{started} };
    }
    %lastProcs = %now; $lastProcsAt = $at;
    return if $secs <= 0;
    $macCpu = least(100, $sum);
    @list = sort { $b->{cpu} <=> $a->{cpu} || $b->{mem} <=> $a->{mem} } @list;
    @allProcs = @list > 400 ? @list[0 .. 399] : @list;
}

sub cpu_temp {
    return undef if $mac;
    for my $d (glob '/sys/class/hwmon/hwmon*') {
        next unless (line_of("$d/name") || '') =~ /^(coretemp|k10temp|zenpower|cpu_thermal)$/;
        my $t = line_of("$d/temp1_input");
        return $t / 1000 if $t;
    }
    undef;
}

my $amd;
sub gpu {
    if (have('nvidia-smi')) {
        my $o = run(5, 'nvidia-smi', '--query-gpu=name,utilization.gpu,temperature.gpu,power.draw,fan.speed,memory.used,memory.total', '--format=csv,noheader,nounits') || '';
        my @f = map { s/^\s+|\s+$//gr } split /,/, (split /\n/, $o)[0] || '';
        if (@f >= 7) {
            my @n = map { /^-?\d+(\.\d+)?$/ ? $_ + 0 : undef } @f;
            return { name => $f[0], pct => $n[1], temp => $n[2], power => $n[3], fan => $n[4], vramUsed => defined $n[5] ? $n[5] * 1048576 : undef, vramTotal => defined $n[6] ? $n[6] * 1048576 : undef };
        }
    }
    return undef if $mac;
    ($amd) = map { dirname($_) } glob '/sys/class/drm/card*/device/gpu_busy_percent' unless defined $amd;
    return undef unless $amd;
    my $n = sub { my $v = line_of($_[0]); defined $v && $v =~ /^\d+$/ ? $v + 0 : undef };
    my ($hw) = glob "$amd/hwmon/hwmon*";
    my ($t, $w) = $hw ? ($n->("$hw/temp1_input"), $n->("$hw/power1_average")) : ();
    { name => 'AMD Radeon', pct => $n->("$amd/gpu_busy_percent"), temp => defined $t ? $t / 1000 : undef, power => defined $w ? $w / 1e6 : undef, fan => undef,
      vramUsed => $n->("$amd/mem_info_vram_used"), vramTotal => $n->("$amd/mem_info_vram_total") };
}

# ---- Sound ----
my $micLevel = 75;
sub pactl { my $o = run(3, 'pactl', '--format=json', @_); $o ? eval { $reader->decode($o) } : undef }
sub level { my $v = shift; my ($first) = values %{ $v->{volume} || {} }; my $p = $first ? $first->{value_percent} || '0' : '0'; $p =~ s/\D.*//; { muted => yes($v->{mute}), volume => least(100, ($p || 0) + 0) } }
sub sound_app { my $p = $_[0]{properties} || {}; lc($p->{'application.process.binary'} || $p->{'application.name'} || '') }

sub audio {
    if ($mac) {
        my $o = osa(3, 'set v to get volume settings', '(output volume of v as text) & "," & (output muted of v as text) & "," & (input volume of v as text)');
        return undef unless defined $o;
        my ($vol, $muted, $in) = split /,\s*/, $o;
        my $mic;
        if ($in =~ /^\d+$/) { $micLevel = $in + 0 if $in > 0; $mic = { volume => $in + 0, muted => yes($in == 0) } }
        # A screen or an interface with its own knob says "missing value".
        return { master => $vol =~ /^\d+$/ ? { volume => $vol + 0, muted => yes($muted eq 'true') } : undef, mic => $mic, apps => [], outputs => [] };
    }
    return undef unless have('pactl');
    my $info = pactl('info') or return undef;
    my ($sinks, $sources, $inputs) = map { pactl('list', $_) || [] } qw(sinks sources sink-inputs);
    my ($sink) = grep { $_->{name} eq ($info->{default_sink_name} || '') } @$sinks;
    my ($source) = grep { $_->{name} eq ($info->{default_source_name} || '') } @$sources;
    my (@apps, %seen);
    for (@$inputs) { my $id = sound_app($_); next if !$id || $seen{$id}++; push @apps, { id => $id, name => $_->{properties}{'application.name'} || $id, %{ level($_) } } }
    { master => $sink ? level($sink) : undef, mic => $source && $source->{name} !~ /\.monitor$/ ? level($source) : undef, apps => \@apps,
      outputs => [map { { id => $_->{name}, name => $_->{description} || $_->{name}, current => yes($sink && $_->{name} eq $sink->{name}) } } @$sinks] };
}

# $muted: undef leaves it, 'toggle', or true or false.
sub set_volume {
    my ($target, $volume, $muted) = @_;
    $target = defined $target ? "$target" : '';
    $volume = int($volume) if defined $volume;
    return 0 if defined $volume && ($volume < 0 || $volume > 100);
    if ($mac) {
        return 0 unless $target eq 'master' || $target eq 'mic';
        my $a = audio() or return 0;
        my $is = $a->{$target};
        $muted = !($is && $is->{muted}) if defined $muted && $muted eq 'toggle';
        if ($target eq 'mic') {
            $volume = $muted ? 0 : $micLevel if !defined $volume;
            return defined osa(3, "set volume input volume $volume") ? 1 : 0;
        }
        my @do;
        push @do, "set volume output volume $volume" if defined $volume;
        push @do, 'set volume output muted ' . ($muted ? 'true' : 'false') if defined $muted;
        return @do && defined osa(3, @do) ? 1 : 0;
    }
    my ($kind, @ids) = $target eq 'master' ? ('sink', '@DEFAULT_SINK@') : $target eq 'mic' ? ('source', '@DEFAULT_SOURCE@')
        : $target =~ /^app:(.+)/ ? ('sink-input', map { $_->{index} } grep { sound_app($_) eq lc $1 } @{ pactl('list', 'sink-inputs') || [] }) : ('');
    for (@ids) {
        return 0 if defined $volume && !works(3, 'pactl', "set-$kind-volume", $_, "$volume%");
        return 0 if defined $muted && !works(3, 'pactl', "set-$kind-mute", $_, $muted eq 'toggle' ? 'toggle' : $muted ? 1 : 0);
    }
    @ids ? 1 : 0;
}
sub set_output { !$mac && defined $_[0] && works(3, 'pactl', 'set-default-sink', $_[0]) }

# ---- What is playing ----
my @mpris = ('/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player');
my ($player, $trackId, $coverKey, $cover, $mediaWait) = ('', '', '', undef, 0);

sub mac_player {
    my %on;
    for (split /\n/, run(3, 'ps', '-axo', 'comm=') || '') { $on{$1} = 1 if m{/(Spotify|Music)\.app/Contents/MacOS/\1$} }
    grep { $on{$_} } qw(Spotify Music);
}
sub mac_media {
    return undef if time < $mediaWait;
    my @paused;
    for my $app (mac_player()) {
        my $art = $app eq 'Spotify' ? 'artwork url of t' : '""';
        my $long = $app eq 'Spotify' ? '(duration of t)' : '((duration of t) * 1000)';
        my $o = osa(4, "tell application \"$app\"", 'set s to player state as text', 'if s is "stopped" then return ""', 'set t to current track', 'set d to (character id 31)',
            "return s & d & (name of t) & d & (artist of t) & d & (album of t) & d & ((round $long) as text) & d & ((round (player position * 1000)) as text) & d & $art", 'end tell');
        # The Mac asks once whether Terminal may control the player; until then, and after a no, not every second.
        if (!defined $o) { $mediaWait = time + 30; next }
        my ($s, $title, $artist, $album, $length, $at, $url) = split /\x1f/, $o;
        next unless defined $title;
        s/[^\d]//g for $length, $at;
        my $m = { title => $title, artist => $artist, album => $album, playing => yes($s eq 'playing'), length => ($length || 0) + 0, at => ($at || 0) + 0, seek => yes($length), source => $app, art => $url || '' };
        if ($s eq 'playing') { $player = $app; return $m }
        push @paused, [$app, $m];
    }
    return undef unless @paused;
    $player = $paused[0][0];
    $paused[0][1];
}
sub prop { my ($who, @names) = @_; my $o = run(2, 'busctl', '--user', '--json=short', 'get-property', $who, @mpris, @names); defined $o ? map { eval { $reader->decode($_)->{data} } } split /\n/, $o : () }
sub linux_media {
    return undef unless have('busctl');
    my @players = map { /^(org\.mpris\.MediaPlayer2\.\S+)/ ? $1 : () } split /\n/, run(2, 'busctl', '--user', '--no-legend', '--no-pager', 'list') || '';
    my $paused;
    for my $who (@players) {
        my ($state, $info) = prop($who, 'PlaybackStatus', 'Metadata');
        next if !$state || $state eq 'Stopped' || ref $info ne 'HASH';
        my $v = sub { my $x = $info->{$_[0]}; $x = $x->{data} if ref $x eq 'HASH'; ref $x eq 'ARRAY' ? join(', ', @$x) : defined $x ? $x : '' };
        # Browsers do not always say these two.
        my ($at) = prop($who, 'Position');
        my ($seek) = prop($who, 'CanSeek');
        my $length = ($v->('mpris:length') || 0) / 1000;
        my $m = { title => $v->('xesam:title'), artist => $v->('xesam:artist'), album => $v->('xesam:album'), playing => yes($state eq 'Playing'), length => int $length,
            at => int(($at || 0) / 1000), seek => yes($seek && $length > 0), source => $who =~ /MediaPlayer2\.([^.]+)/ ? $1 : '', art => $v->('mpris:artUrl'), who => $who, track => $v->('mpris:trackid') };
        if ($state eq 'Playing') { $paused = $m; last }
        $paused ||= $m;
    }
    return undef unless $paused;
    $player = delete $paused->{who}; $trackId = delete $paused->{track};
    $paused;
}
# The picture is read once for each song; `cover` is its name.
sub media {
    my $m = $mac ? mac_media() : linux_media();
    if (!$m) { $coverKey = ''; return undef }
    my $art = delete $m->{art};
    if ($art && $art ne $coverKey) {
        $coverKey = $art; $cover = undef;
        my $data;
        if ($art =~ m{^file://(/.+)}) { my $f = $1; $f =~ s/%([0-9a-f]{2})/chr hex $1/gie; $data = slurp(bytes($f)) if -s bytes($f) && -s _ < 5e6 }
        elsif ($art =~ m{^https://}) { $data = run(6, 'curl', '-qsfL', '--proto', '=https', '--max-filesize', '5000000', '--max-time', '5', '--', $art) }
        elsif ($art =~ m{^data:image/[\w+.-]+;base64,(.+)}s) { $data = decode_base64($1) }
        $cover = { name => substr(sha1_hex($data), 0, 16), data => encode_base64($data, '') } if $data;
    }
    $m->{cover} = $art && $cover ? $cover->{name} : undef;
    $m;
}
sub media_act {
    my ($action, $at) = @_;
    media() unless $player;
    return 0 unless $player;
    if ($mac) {
        my $do = { toggle => 'playpause', next => 'next track', previous => 'previous track', seek => 'set player position to ' . sprintf('%.1f', ($at || 0) / 1000) }->{$action} or return 0;
        return defined osa(4, "tell application \"$player\" to $do") ? 1 : 0;
    }
    if ($action eq 'seek') { return $trackId && works(3, 'busctl', '--user', 'call', $player, @mpris, 'SetPosition', 'ox', $trackId, int(($at || 0) * 1000)) }
    my $do = { toggle => 'PlayPause', next => 'Next', previous => 'Previous' }->{$action} or return 0;
    works(3, 'busctl', '--user', 'call', $player, @mpris, $do);
}

# ---- Keys ----
my %x11 = (win => 'super', enter => 'Return', esc => 'Escape', tab => 'Tab', space => 'space', backspace => 'BackSpace', delete => 'Delete', insert => 'Insert', home => 'Home', end => 'End',
    pageup => 'Prior', pagedown => 'Next', left => 'Left', up => 'Up', right => 'Right', down => 'Down', printscreen => 'Print', plus => 'plus', '-' => 'minus', ',' => 'comma', '.' => 'period');
my %macKeys = (enter => 36, tab => 48, space => 49, backspace => 51, esc => 53, home => 115, pageup => 116, delete => 117, end => 119, pagedown => 121, left => 123, right => 124, down => 125, up => 126,
    f1 => 122, f2 => 120, f3 => 99, f4 => 118, f5 => 96, f6 => 97, f7 => 98, f8 => 100, f9 => 101, f10 => 109, f11 => 103, f12 => 111);
my %macMods = (ctrl => 'control down', shift => 'shift down', alt => 'option down', win => 'command down');
sub press {
    my @parts = map { s/^\s+|\s+$//gr } split /\+/, lc(defined $_[0] ? $_[0] : '');
    my $key = pop @parts;
    return 0 if !defined $key || grep { !$macMods{$_} } @parts;
    return 0 unless $key =~ /^[a-z0-9]$/ || $key =~ /^f([1-9]|1\d|2[0-4])$/ || $x11{$key} && $key ne 'win';
    if ($mac) {
        my $what = $macKeys{$key} ? "key code $macKeys{$key}" : length $key == 1 ? "keystroke \"$key\"" : $key eq 'plus' ? 'keystroke "+"' : return 0;
        $what .= ' using {' . join(', ', map { $macMods{$_} } @parts) . '}' if @parts;
        return defined osa(5, "tell application \"System Events\" to $what") ? 1 : 0;
    }
    my $k = $x11{$key} || ($key =~ /^f\d/ ? uc $key : $key);
    if ($ENV{WAYLAND_DISPLAY} && have('wtype')) {
        my %mod = (ctrl => 'ctrl', shift => 'shift', alt => 'alt', win => 'logo');
        return works(3, 'wtype', (map { ('-M', $mod{$_}) } @parts), '-k', $k, (map { ('-m', $mod{$_}) } @parts));
    }
    works(3, 'xdotool', 'key', '--clearmodifiers', join '+', (map { $x11{$_} || $_ } @parts), $k);
}

# ---- Programs and windows ----
sub app_folders { $mac ? ('/Applications', '/Applications/Utilities', '/System/Applications', '/System/Applications/Utilities', "$home/Applications")
    : ("$home/.local/share/applications", "$home/.local/share/flatpak/exports/share/applications", '/usr/local/share/applications', '/usr/share/applications', '/var/lib/flatpak/exports/share/applications', '/var/lib/snapd/desktop/applications') }
my (%desktop, $desktopAt);
sub entry {
    my $t = slurp($_[0]) || return undef;
    $t =~ /^\[Desktop Entry\]\s*$(.*?)(?=^\[|\z)/ms or return undef;
    my %e;
    for (split /\n/, $1) { $e{$1} = text($2) if /^([\w-]+(?:\[\w+\])?)\s*=\s*(.*?)\s*$/ && !exists $e{$1} }
    \%e;
}
sub apps {
    my (@list, %seen);
    my $lang = $link{lang} =~ /^\w\w$/ ? $link{lang} : substr($ENV{LANG} || 'en', 0, 2);
    for my $folder (app_folders()) {
        opendir(my $d, $folder) or next;
        for my $f (sort readdir $d) {
            if ($mac) { push @list, { name => text($f =~ s/\.app$//r), target => text("$folder/$f") } if $f =~ /^[^.].*\.app$/; next }
            next if $f !~ /\.desktop$/ || $seen{$f}++;
            my $e = entry("$folder/$f") or next;
            next if ($e->{NoDisplay} || '') eq 'true' || ($e->{Hidden} || '') eq 'true' || ($e->{Type} || '') ne 'Application' || !$e->{Name};
            push @list, { name => $e->{"Name[$lang]"} || $e->{Name}, target => text("$folder/$f") };
            my $exec = basename((grep { !/=|^(env|flatpak|run)$/ } split ' ', $e->{Exec} || '')[0] || '');
            $desktop{lc $exec} ||= "$folder/$f" if $exec;
        }
    }
    $desktopAt = time;
    @list = sort { lc $a->{name} cmp lc $b->{name} } @list;
    \@list;
}

sub open_target {
    my $t = shift;
    return 0 unless defined $t && length $t && $t !~ /^-/;
    return 0 if $t =~ m{^/} && !-e bytes($t);
    return works(10, 'open', $t) if $mac;
    if ($t =~ m{^/.+\.desktop$}) {
        return 1 if have('gio') && works(5, 'gio', 'launch', $t);
        return 1 if have('gtk-launch') && works(5, 'gtk-launch', basename($t));
        my $e = entry(bytes($t)) or return 0;
        my $exec = $e->{Exec} || return 0;
        $exec =~ s/%%/\0/g; $exec =~ s/%[a-zA-Z]//g; $exec =~ s/\0/%/g;
        return launch('sh', '-c', "exec $exec");
    }
    launch('xdg-open', $t);
}

# A picture of an app as PNG.
sub icon {
    my ($t, $size) = (bytes($_[0]), $_[1] || 256);
    if ($mac) {
        return undef unless $t =~ m{^/.+\.app$} && -d $t;
        my $name = run(3, 'defaults', 'read', "$t/Contents/Info", 'CFBundleIconFile') || run(3, 'defaults', 'read', "$t/Contents/Info", 'CFBundleIconName') || return undef;
        $name =~ s/\s+$//; $name .= '.icns' unless $name =~ /\.icns$/;
        my $from = "$t/Contents/Resources/" . basename($name);
        return undef unless -f $from;
        my $tmp = File::Temp->new(SUFFIX => '.png');
        works(5, 'sips', '-s', 'format', 'png', '-Z', $size, $from, '--out', "$tmp") or return undef;
        return slurp("$tmp");
    }
    return undef unless $t =~ m{^/.+\.desktop$};
    my $e = entry($t) or return undef;
    my $name = bytes($e->{Icon} || return undef);
    my @files;
    if ($name =~ m{^/}) { @files = ($name) }
    else {
        $name =~ s/\.(png|svg|xpm)$//; $name = basename($name);
        for my $base ("$home/.local/share/icons", "$home/.local/share/flatpak/exports/share/icons", '/usr/share/icons', '/var/lib/flatpak/exports/share/icons') {
            for my $theme ('hicolor', 'Adwaita', 'breeze', 'Papirus', 'Yaru') { push @files, map { "$base/$theme/${_}x$_/apps/$name.png" } 256, 512, 192, 128, 96, 64, 48 }
            push @files, "$base/hicolor/scalable/apps/$name.svg";
        }
        push @files, "/usr/share/pixmaps/$name.png", "/usr/share/pixmaps/$name.svg";
    }
    for my $f (@files) {
        next unless -s $f && -s _ < 3e6;
        return slurp($f) if $f =~ /\.png$/;
        my $png = $f =~ /\.svg$/ && have('rsvg-convert') ? run(5, 'rsvg-convert', '-w', $size, '-h', $size, $f) : undef;
        return $png if $png;
    }
    undef;
}

sub started_of { my $pid = shift; my ($p) = grep { $_->{pid} == $pid } raw_procs_cached(); $p }
my ($rawAt, @raw) = (0);
sub raw_procs_cached { if (time - $rawAt > 1) { @raw = raw_procs(); $rawAt = time } @raw }

sub wm_id { sprintf '0x%08x', $_[0] }
sub wm_windows {
    return () if $mac || !have('wmctrl');
    my %by = map { ($_->{pid} => $_) } raw_procs_cached();
    my @w;
    for (split /\n/, run(3, 'wmctrl', '-lpG') || '') {
        next unless /^(0x[0-9a-f]+)\s+(-?\d+)\s+(\d+)\s+-?\d+\s+-?\d+\s+\d+\s+\d+\s+\S+\s?(.*)$/;
        # -1: panels and desktops, on every workspace.
        next if $2 < 0 || !$3;
        my $p = $by{$3 + 0};
        push @w, { id => '' . hex($1), pid => $3 + 0, title => text($4), name => $p ? $p->{name} : '', started => $p ? $p->{started} : 0 } if $p;
    }
    @w;
}
# The apps with a window that may be closed.
sub open_apps {
    my @list;
    if ($mac) {
        my $o = run(4, 'lsappinfo', 'list') || '';
        my %by = map { ($_->{pid} => $_) } raw_procs_cached();
        for (split /^\s*\d+\)\s/m, $o) {
            next unless /type="Foreground"/ && /pid\s*=\s*(\d+)/;
            my $p = $by{$1} or next;
            my $name = /^"([^"]+)"/ ? text($1) : $p->{name};
            my $file = /bundle path="([^"]+)"/ ? text($1) : '';
            # This Terminal window holds the connection.
            next if $name =~ /^(Finder|Terminal|iTerm2)$/;
            push @list, { pid => $p->{pid}, started => $p->{started}, name => $name, title => '', file => $file, windows => 1, hung => yes(0) };
        }
        return @list;
    }
    apps() if !$desktopAt || time - $desktopAt > 600;
    my %by;
    for my $w (wm_windows()) {
        next if protected($w->{name}, $w->{pid});
        if ($by{$w->{pid}}) { $by{$w->{pid}}{windows}++; next }
        my $file = $desktop{lc $w->{name}} || '';
        push @list, $by{$w->{pid}} = { pid => $w->{pid}, started => $w->{started}, name => $w->{name}, title => $w->{title}, file => text($file), windows => 1, hung => yes(0) };
    }
    @list;
}
sub quit_app {
    my ($a) = grep { $_->{pid} == $_[0] } open_apps() or return 0;
    return works(10, 'osascript', '-e', 'on run a', '-e', 'tell application (item 1 of a) to quit', '-e', 'end run', $a->{file} || $a->{name}) if $mac;
    my $n = 0;
    for (wm_windows()) { $n++ if $_->{pid} == $_[0] && works(3, 'wmctrl', '-ic', wm_id($_->{id})) }
    $n > 0;
}
sub quit_named { my $n = lc(defined $_[0] ? $_[0] : ''); my $done = 0; for (open_apps()) { $done++ if lc $_->{name} eq $n && quit_app($_->{pid}) } $done }

sub front_window { my $o = $mac || !$ENV{DISPLAY} ? undef : run(2, 'xdotool', 'getactivewindow'); defined $o && $o =~ /(\d+)/ ? $1 : 0 }
sub front {
    if ($mac) { my $asn = run(2, 'lsappinfo', 'front') || return ''; $asn =~ s/\s+$//; return (run(2, 'lsappinfo', 'info', '-only', 'name', $asn) || '') =~ /="([^"]*)"/ ? text($1) : '' }
    my $w = front_window() or return '';
    my $pid = run(2, 'xdotool', 'getwindowpid', $w) || return '';
    $pid =~ s/\D//g;
    text(line_of("/proc/$pid/comm") || '');
}
sub windows {
    return undef if $mac || !have('wmctrl') || !defined run(3, 'wmctrl', '-m');
    my $front = front_window();
    [map {
        my $state = have('xprop') ? run(2, 'xprop', '-id', wm_id($_->{id}), '_NET_WM_STATE') || '' : '';
        { id => $_->{id}, pid => $_->{pid}, title => $_->{title}, app => $_->{name}, exe => $_->{name}, file => text($desktop{lc $_->{name}} || ''), icon => '', screen => '',
          min => yes($state =~ /HIDDEN/), max => yes($state =~ /MAXIMIZED_VERT/ && $state =~ /MAXIMIZED_HORZ/), front => yes($front && $_->{id} == $front) }
    } grep { ($ENV{WINDOWID} || 0) != $_->{id} } wm_windows()];
}
sub window_act {
    my ($id, $act) = @_;
    return 0 unless defined $id && grep { $_->{id} eq $id } wm_windows();
    my $n = $id;
    $id = wm_id($id);
    return works(3, 'wmctrl', '-ia', $id) if $act eq 'focus';
    return works(3, 'wmctrl', '-ic', $id) if $act eq 'close';
    return works(3, 'xdotool', 'windowminimize', $n) if $act eq 'min';
    return works(3, 'wmctrl', '-ir', $id, '-b', ($act eq 'max' ? 'add' : 'remove') . ',maximized_vert,maximized_horz') && works(3, 'wmctrl', '-ia', $id) if $act eq 'max' || $act eq 'restore';
    0;
}

sub protected {
    my ($name, $pid) = @_;
    $pid <= 1 || $pid == $$ || $pid == $main || $pid == getppid() || (grep { $_ == $pid } @kids)
        || $name =~ /^(launchd|kernel_task|WindowServer|loginwindow|Finder|Dock|SystemUIServer|ControlCenter|coreaudiod|systemd.*|init|dbus.*|gdm.*|sddm.*|gnome-shell|gnome-session.*|plasmashell|kwin.*|Xorg|Xwayland|mutter.*|cinnamon.*|xfwm4|xfce4-session|pipewire.*|wireplumber|pulseaudio|NetworkManager|sshd)$/;
}
sub stop_proc {
    my ($pid, $started) = @_;
    return 'gone' unless $pid =~ /^\d+$/;
    my ($p) = grep { $_->{pid} == $pid } raw_procs();
    return 'gone' if !$p || abs($p->{started} - $started) > 1000;
    return 'protected' if protected($p->{name}, $pid);
    kill('KILL', $pid) ? 'ok' : 'failed';
}

sub system_act {
    my $a = shift;
    if ($a eq 'lock') {
        return works(5, 'pmset', 'displaysleepnow') if $mac;
        return works(5, 'loginctl', 'lock-session') || works(5, 'xdg-screensaver', 'lock');
    }
    # A moment later, so the phone hears back first.
    return launch('sh', '-c', $mac ? 'sleep 1; pmset sleepnow' : 'sleep 1; systemctl suspend') if $a eq 'suspend';
    if ($a eq 'shutdown') { return launch('sh', '-c', $mac ? q(sleep 1; osascript -e 'tell application "System Events" to shut down') : 'sleep 1; systemctl poweroff') }
    0;
}

# ---- Screens ----
my ($screens, $screensAt);
sub screens {
    return $screens if $screens && time - $screensAt < 30;
    my @list;
    if ($mac) {
        my $o = run(10, 'system_profiler', 'SPDisplaysDataType', '-json');
        my $d = $o ? eval { $reader->decode($o) } : undef;
        for my $g (@{ $d ? $d->{SPDisplaysDataType} || [] : [] }) {
            for (@{ $g->{spdisplays_ndrvs} || [] }) {
                my ($w, $h) = ($_->{_spdisplays_resolution} || $_->{_spdisplays_pixels} || '') =~ /(\d+)\s*x\s*(\d+)/ or next;
                push @list, { id => $_->{_name} || 'Screen', primary => yes(($_->{spdisplays_main} || '') eq 'spdisplays_yes'), width => $w + 0, height => $h + 0, brightness => -1 };
            }
        }
        # screencapture numbers them with the main one first.
        @list = sort { ($b->{primary} ? 1 : 0) <=> ($a->{primary} ? 1 : 0) } @list;
    } else {
        my ($light) = glob '/sys/class/backlight/*';
        for my $c (glob '/sys/class/drm/card*-*') {
            next unless (line_of("$c/status") || '') eq 'connected' && (slurp("$c/modes") || '') =~ /^(\d+)x(\d+)/;
            my ($w, $h) = ($1, $2);
            my $id = basename($c); $id =~ s/^card\d+-//;
            my $b = -1;
            if ($light && $id =~ /^(eDP|LVDS|DSI)/) { my ($now, $max) = map { line_of("$light/$_") } qw(brightness max_brightness); $b = int(100 * $now / $max + .5) if $max }
            push @list, { id => $id, primary => yes(!@list), width => $w + 0, height => $h + 0, brightness => $b };
        }
    }
    $screensAt = time;
    $screens = @list ? \@list : undef;
}
sub set_brightness {
    my ($id, $value) = @_;
    return 0 if $mac || $value !~ /^\d+$/ || $value > 100;
    my ($light) = glob '/sys/class/backlight/*' or return 0;
    return 0 if defined $id && length $id && !grep { $_->{id} eq $id && $_->{brightness} >= 0 } @{ screens() || [] };
    my $max = line_of("$light/max_brightness") || return 0;
    $screens = undef;
    works(3, 'busctl', 'call', 'org.freedesktop.login1', '/org/freedesktop/login1/session/auto', 'org.freedesktop.login1.Session', 'SetBrightness', 'ssu', 'backlight', basename($light), int($max * most(1, $value) / 100));
}
sub screens_off { $mac ? works(5, 'pmset', 'displaysleepnow') : $ENV{DISPLAY} ? works(3, 'xset', 'dpms', 'force', 'off') : 0 }

my %shot = (id => '');
sub image_size {
    my $d = shift;
    return unpack('NN', substr $d, 16, 8) if $d =~ /^\x89PNG/;
    my $i = 2;
    while ($i + 9 < length $d) {
        my ($ff, $m, $len) = unpack 'CCn', substr $d, $i, 4;
        return reverse unpack('nn', substr $d, $i + 5, 4) if $m >= 0xc0 && $m <= 0xcf && $m != 0xc4 && $m != 0xc8 && $m != 0xcc;
        last if $ff != 0xff;
        $i += 2 + $len;
    }
    (0, 0);
}
sub capture {
    my $id = shift;
    my $dir = File::Temp->newdir;
    my $f = "$dir/shot.jpg";
    if ($mac) {
        my $list = screens() || [];
        my ($n) = grep { $list->[$_]{id} eq ($id || '') } 0 .. $#$list;
        works(10, 'screencapture', '-x', '-t', 'jpg', '-D', ($n || 0) + 1, $f) or return undef;
        run(10, 'sips', '-Z', 2560, $f);
    } else {
        my $png = "$dir/shot.png";
        my $ok = $ENV{WAYLAND_DISPLAY} && have('grim') && works(10, 'grim', ($id ? ('-o', $id) : ()), $png)
            || have('gnome-screenshot') && works(10, 'gnome-screenshot', '-f', $png)
            || have('spectacle') && works(10, 'spectacle', '-b', '-n', '-f', '-o', $png)
            || have('scrot') && works(10, 'scrot', $png)
            || have('import') && works(10, 'import', '-window', 'root', $png);
        return undef unless $ok && -s $png;
        my $conv = have('magick') || have('convert');
        $f = $png unless $conv && works(10, $conv, $png, '-resize', '2560x2560>', '-quality', 85, $f);
    }
    my $d = slurp($f) or return undef;
    my ($w, $h) = image_size($d);
    %shot = (id => join('', map { sprintf '%02x', ord } split //, secret(16)), data => $d);
    { id => $shot{id}, data => encode_base64($d, ''), width => $w + 0, height => $h + 0 };
}
sub copy_capture {
    return 0 if !$shot{id} || !defined $_[0] || $_[0] ne $shot{id};
    my $type = $shot{data} =~ /^\x89PNG/ ? 'image/png' : 'image/jpeg';
    if ($mac) {
        my $tmp = File::Temp->new(SUFFIX => '.jpg'); binmode $tmp; print $tmp $shot{data}; close $tmp;
        return defined osa(5, "set the clipboard to (read (POSIX file \"$tmp\") as JPEG picture)") ? 1 : 0;
    }
    $ENV{WAYLAND_DISPLAY} && feed($shot{data}, 'wl-copy', '-t', $type) || feed($shot{data}, 'xclip', '-selection', 'clipboard', '-t', $type);
}
sub secret { my $n = shift; my $d = slurp('/dev/urandom', $n); die "no random\n" unless defined $d && length $d == $n; $d }

# ---- Clipboard ----
my ($clipSeq, $clipSum) = (0, '');
sub clip_read {
    my ($value, $hidden);
    if ($mac) {
        my $o = run(4, 'osascript', '-l', 'JavaScript', '-e', q{ObjC.import('AppKit'); var p = $.NSPasteboard.generalPasteboard, t = ObjC.deepUnwrap(p.types) || [], h = t.some(function (x) { return /org\.nspasteboard\.(Concealed|Transient)Type|com\.agilebits\.onepassword/.test(x) }); JSON.stringify({ hidden: h, text: h ? null : ObjC.unwrap(p.stringForType('public.utf8-plain-text')) || null })});
        my $r = $o ? eval { $reader->decode($o) } : undef or return { seq => -1 };
        ($value, $hidden) = ($r->{text}, $r->{hidden});
    } else {
        my $wl = $ENV{WAYLAND_DISPLAY} && have('wl-paste');
        return { seq => -1 } unless $wl || $ENV{DISPLAY} && have('xclip');
        my $types = ($wl ? run(2, 'wl-paste', '-l') : run(2, 'xclip', '-o', '-selection', 'clipboard', '-t', 'TARGETS')) || '';
        # KeePassXC and others mark what is a password.
        $hidden = $types =~ /x-kde-passwordManagerHint/;
        $value = $wl ? run(2, 'wl-paste', '-n') : run(2, 'xclip', '-o', '-selection', 'clipboard') if !$hidden && $types =~ m{text/plain|UTF8_STRING|STRING};
    }
    $value = defined $value ? text($value) : undef;
    $value = substr $value, 0, 20000 if defined $value;
    my $sum = $hidden ? 'hidden' : defined $value ? sha1_hex(bytes($value)) : '';
    if ($sum ne $clipSum) { $clipSum = $sum; $clipSeq++ }
    { seq => $clipSeq, text => $value, hidden => yes($hidden) };
}
sub clip_write {
    my $t = bytes($_[0]);
    return feed($t, 'env', 'LC_ALL=en_US.UTF-8', 'pbcopy') if $mac;
    $ENV{WAYLAND_DISPLAY} && feed($t, 'wl-copy') || feed($t, 'xclip', '-selection', 'clipboard') || 0;
}

# ---- Files ----
sub downloads { my $d = $mac ? '' : run(2, 'xdg-user-dir', 'DOWNLOAD') || ''; $d =~ s/\s+$//; $d && $d ne $home && $d ne "$home/" ? $d : "$home/Downloads" }
my $inboxDir;
sub inbox { $inboxDir ||= downloads() . '/Phone Deck' }
sub outbox {
    my ($es, $en) = ("Enviar al tel\xc3\xa9fono", 'Send to phone');
    for ($es, $en) { return inbox() . "/$_" if -d inbox() . "/$_" }
    my $p = inbox() . '/' . ($link{lang} eq 'en' ? $en : $es);
    make_path($p);
    $p;
}
sub safe_name {
    my $n = basename(text($_[0]) =~ s/\\/\//gr);
    $n =~ s/[<>:"|?*\x00-\x1f\/]/_/g; $n =~ s/^[.\s]+|[.\s]+$//g;
    $n = 'archivo-' . now_ms() unless length $n;
    # Names count in bytes here.
    chop $n while length(bytes($n)) > 200;
    $n;
}
sub file_put {
    my $o = shift;
    return { ok => yes(0) } unless ($o->{id} || '') =~ /^[\w-]{8,64}$/;
    make_path(inbox());
    my $temp = inbox() . "/.$o->{id}.part";
    if ($o->{at} != (-s $temp || 0)) { unlink $temp; return { ok => yes(0) } }
    open(my $h, '>>:raw', $temp) or return { ok => yes(0) };
    print $h decode_base64($o->{data}); close $h or return { ok => yes(0) };
    return { ok => yes(1), name => '' } unless $o->{last};
    my $clean = safe_name($o->{name});
    my ($stem, $ext) = $clean =~ /^(.+?)(\.[^.]*)?$/;
    $ext = '' unless defined $ext;
    my ($name, $i) = ($clean, 1);
    $name = "$stem (" . $i++ . ")$ext" while -e inbox() . '/' . bytes($name);
    rename($temp, inbox() . '/' . bytes($name)) or return { ok => yes(0) };
    { ok => yes(1), name => $name };
}
sub file_list {
    my $out = outbox();
    opendir(my $d, $out) or return { outbox => [], folder => text($out) };
    my @l = sort { $b->{time} <=> $a->{time} } map { my @s = stat "$out/$_"; { name => text($_), size => $s[7], time => $s[9] * 1000 } } grep { !/^\./ && -f "$out/$_" } readdir $d;
    splice @l, 50 if @l > 50;
    { outbox => \@l, folder => text($out) };
}
sub file_get {
    my $o = shift;
    my $name = bytes($o->{name});
    my $f = outbox() . "/$name";
    return { ok => yes(0) } if $name =~ m{/} || $name =~ /^\./ || !-f $f;
    open(my $h, '<:raw', $f) or return { ok => yes(0) };
    seek $h, $o->{at}, 0;
    my $d = ''; read $h, $d, least($o->{len}, 2_000_000);
    { ok => yes(1), size => -s $f, data => encode_base64($d, '') };
}

# What could run something is never opened from the phone, only shown in its folder.
my %found;
sub dangerous {
    my $p = shift;
    return 1 if $p !~ /\.(\w+)$/ || -x $p;
    lc($1) =~ /^(app|command|tool|pkg|mpkg|dmg|workflow|scpt|scptd|applescript|terminal|desktop|sh|bash|zsh|fish|csh|run|bin|appimage|deb|rpm|flatpakref|snap|jar|jnlp|py|pyw|pyz|pl|rb|js|php|exe|bat|cmd|msi|ps1|vbs|iso|img|url|webloc|inetloc|fileloc|docm|xlsm|pptm|so|dylib|mobileconfig|prefpane|service)$/;
}
sub find_files {
    my @words = grep { length } map { s/[\x00-\x1f"\\]//gr } split ' ', $_[0];
    return [] unless @words;
    splice @words, 6 if @words > 6;
    my $o;
    if ($mac) { $o = run(5, 'mdfind', '-onlyin', $home, join ' && ', map { "kMDItemFSName == \"*" . s/([*?])/\\$1/gr . "*\"cd" } @words) }
    else {
        my @names = map { ('-iname', '*' . s/([*?\[\]])/\\$1/gr . '*') } @words;
        # What it found before the time ran out is good enough.
        $o = run(8, 'timeout', '4', 'sh', '-c', 'find "$@" 2>/dev/null; true', 'sh', $home, '-maxdepth', 7, '-name', '.*', '!', '-path', $home, '-prune', '-o', '-name', 'node_modules', '-prune', '-o', @names, '-print')
    }
    return [] unless defined $o;
    my @files = split /\n/, $o;
    splice @files, 3000 if @files > 3000;
    my @l = grep { defined $_->[1] } map { [$_, (stat $_)[9]] } grep { !m{/\.} && !m{/Library/} } @files;
    @l = sort { $b->[1] <=> $a->[1] } @l;
    splice @l, 20 if @l > 20;
    %found = () if keys %found > 2000;
    [map {
        my ($p, $t) = @$_;
        my $dir = -d $p && $p !~ /\.app$/;
        $found{$p} = 1;
        { path => text($p), name => text(basename($p)), folder => text(dirname($p)), dir => yes($dir), run => yes(!$dir && dangerous($p)), size => $dir ? 0 : (-s $p || 0) + 0, time => $t * 1000 }
    } @l];
}
sub open_found {
    my ($p, $folder) = (bytes($_[0]), $_[1]);
    return 0 unless $found{$p} && -e $p;
    return $mac ? works(5, 'open', '-R', $p) : open_target(dirname($p)) if $folder;
    return 0 if (!-d $p || $p =~ /\.app$/) && dangerous($p);
    open_target($p);
}

sub photo_folder { my $f = bytes($_[0]); $f =~ s{^~(?=/|$)}{$home}; $f }
sub photos {
    my $f = photo_folder($_[0]);
    return { problem => 'none' } unless length $f;
    return { problem => 'missing' } unless $f =~ m{^/} && -d $f;
    my @l = map { [$_, (stat $_)[9] || 0] } split /\0/, run(30, 'find', $f, '-maxdepth', 5, '-type', 'f', '(', map({ ($_ ? '-o' : (), '-iname', '*.' . (qw(jpg jpeg png webp heic heif))[$_]) } 0 .. 5), ')', '-print0') || '';
    @l = sort { $b->[1] <=> $a->[1] } @l;
    splice @l, 500 if @l > 500;
    { list => [map { { path => text($_->[0]), time => $_->[1] * 1000 } } @l] };
}
sub photo {
    my ($f, $max) = (bytes($_[0]), least(3000, most(200, int($_[1] || 1600))));
    return undef unless $f =~ m{^/} && $f =~ /\.(jpe?g|png|heic|heif|webp|bmp|gif)$/i && -s $f;
    my $dir = File::Temp->newdir;
    my $out = "$dir/p.jpg";
    my $conv = have('magick') || have('convert');
    my $ok = $mac ? works(20, 'sips', '-s', 'format', 'jpeg', '-Z', $max, $f, '--out', $out) : $conv && works(20, $conv, "${f}[0]", '-auto-orient', '-resize', "${max}x$max>", '-quality', 85, $out);
    my $d = $ok ? slurp($out) : -s $f < 6e6 && $f !~ /\.hei[cf]$/i ? slurp($f) : undef;
    return undef unless $d;
    { data => encode_base64($d, ''), taken => (stat $f)[9] * 1000, lat => undef, lon => undef };
}

# ---- What the alerts look at ----
my ($netAt, $online, $misses, $known, @fresh) = (0, undef, 0);
sub reach { my $s = IO::Socket::INET->new(PeerAddr => $_[0], PeerPort => 443, Timeout => 1.5); $s ? 1 : 0 }
sub watch {
    my ($wantNet, $wantFiles) = @_;
    if (!$wantNet) { ($online, $misses) = (undef, 0) }
    elsif (time - $netAt >= 5) {
        $netAt = time;
        if (reach('1.1.1.1') || reach('8.8.8.8')) { ($online, $misses) = (1, 0) }
        # One lost answer is nothing; two in a row is the internet down.
        elsif (++$misses >= 2) { $online = 0 }
    }
    if (!$wantFiles) { $known = undef; @fresh = () }
    else {
        my $d = downloads();
        my %now;
        if (opendir my $h, $d) { for (readdir $h) { next if /^\./ || /\.(crdownload|part|partial|tmp|temp|opdownload|download|aria2)$/i || !-f "$d/$_"; $now{$_} = -s _ } }
        if ($known) {
            for (keys %now) {
                next unless $now{$_};
                # Whole when it is there with the same size twice.
                if (!exists $known->{$_}) { $known->{$_} = [$now{$_}, 0] }
                elsif (!$known->{$_}[1]) {
                    if ($known->{$_}[0] == $now{$_}) { $known->{$_}[1] = 1; push @fresh, { name => text($_), size => $now{$_}, at => now_ms() } unless -e "$d/$_.part" || -e "$d/$_.crdownload" }
                    else { $known->{$_}[0] = $now{$_} }
                }
            }
            delete $known->{$_} for grep { !exists $now{$_} } keys %$known;
        } else { $known = { map { ($_ => [$now{$_}, 1]) } keys %now } }
        @fresh = grep { $_->{at} > now_ms() - 60000 } @fresh;
    }
    { online => defined $online ? yes($online) : undef, front => front(), files => [@fresh] };
}

# ---- Internet speed, as on Windows: Cloudflare's own test ----
my %speed = (running => 0, problem => undef, history => [], last => time, asked => 0);
sub speed_test {
    my $url = 'https://speed.cloudflare.com/';
    my @c = ('curl', '-qs', '-A', 'PhoneDeck', '-o', '/dev/null');
    my @pings = sort { $a <=> $b } map { (run(5, @c, '-w', '%{time_namelookup} %{time_connect}', "${url}__down?bytes=0") || '') =~ /([\d.]+) ([\d.]+)/ ? ($2 - $1) * 1000 : () } 1 .. 5;
    return { problem => 'no answer' } unless @pings;
    my $together = sub {
        my ($n, $field, @args) = @_;
        my @h;
        for (1 .. $n) { if (open(my $h, '-|', @c, '--max-time', 4, '-w', "%{$field}", @args)) { push @h, $h } }
        my $sum = 0; for my $h (@h) { local $/; my $v = <$h>; $sum += $1 if defined $v && $v =~ /([\d.]+)/; close $h }
        $sum * 8 / 1e6;
    };
    my $down = $together->(4, 'speed_download', "${url}__down?bytes=50000000");
    my $tmp = File::Temp->new; binmode $tmp; my $block = secret(1 << 16); print $tmp $block for 1 .. 160; close $tmp;
    my $up = $together->(3, 'speed_upload', '--data-binary', "\@$tmp", "${url}__up");
    { at => now_ms(), down => sprintf('%.1f', $down) + 0, up => sprintf('%.1f', $up) + 0, ping => int($pings[@pings / 2] + .5) };
}
sub speed_start { return 0 if $speed{running}; $speed{running} = 1; $speed{problem} = undef; job('speed', \&speed_test); 1 }
sub speed_done {
    my $r = shift;
    @speed{'running', 'last'} = (0, time);
    if (!$r->{at}) { $speed{problem} = $r->{problem} || 'failed'; return }
    push @{ $speed{history} }, $r;
    $speed{history} = [grep { $_->{at} > now_ms() - 86400_000 } @{ $speed{history} }];
    shift @{ $speed{history} } while @{ $speed{history} } > 48;
}
sub speed_state { $speed{asked} = time; { running => yes($speed{running}), problem => $speed{problem}, history => $speed{history} } }
sub speed_clock { speed_start() if !$speed{running} && time - $speed{asked} < 900 && time - $speed{last} >= 3600 }

# ---- What a button does ----
sub step {
    my $s = shift;
    my $t = $s->{type} || '';
    return open_target($s->{target}) if $t eq 'app';
    return open_target($s->{url}) if $t eq 'url';
    return press($s->{keys}) if $t eq 'keys';
    if ($t eq 'command') {
        my $pid = fork; return 0 unless defined $pid;
        if (!$pid) { POSIX::setsid(); $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP); chdir $home; open STDIN, '<', '/dev/null'; open STDOUT, '>', '/dev/null'; open STDERR, '>', '/dev/null'; exec 'sh', '-c', bytes($s->{command}) or POSIX::_exit(127) }
        # A program that stays open counts as started after ten seconds.
        for (1 .. 100) { return $? == 0 if waitpid($pid, POSIX::WNOHANG()) == $pid; sleep .1 }
        return 1;
    }
    if ($t eq 'webhook') {
        return 0 unless ($s->{url} || '') =~ m{^https?://}i;
        my %o = (url => $s->{url}, request => $s->{method} eq 'POST' ? 'POST' : 'GET', 'max-time' => 10);
        my @h; push @h, "Authorization: $s->{auth}" if $s->{auth};
        if ($s->{method} eq 'POST' && length($s->{body} || '')) { $o{'data-raw'} = $s->{body}; push @h, 'Content-Type: ' . ($s->{body} =~ /^\s*[\[{]/ ? 'application/json' : 'text/plain') }
        my ($code) = web(\%o, \@h);
        return $code >= 200 && $code < 400;
    }
    if ($t eq 'audio') { return $s->{action} eq 'set' ? set_volume($s->{target}, $s->{volume}, undef) : set_volume($s->{target}, undef, $s->{action} eq 'toggle' ? 'toggle' : $s->{action} eq 'mute' ? 1 : 0) }
    return media_act($s->{action}, 0) if $t eq 'media';
    return system_act($s->{action}) if $t eq 'system';
    if ($t eq 'wait') { sleep least(60, $s->{seconds}); return 1 }
    # The phone keeps the pomodoro itself, and changes its own theme and page.
    return 1 if $t eq 'pomodoro' || $t eq 'theme' || $t eq 'page';
    return quit_named($s->{name}) > 0 if $t eq 'close';
    return set_output($s->{id}) if $t eq 'output';
    return set_brightness($s->{screen}, $s->{value}) if $t eq 'brightness';
    0;
}

# ---- AI tools' limits, read as on Windows ----
sub claude_usage {
    return { problem => 'missing' } unless have('claude');
    my ($a, $b, $c) = (run(30, 'claude', '--version') || '') =~ /(\d+)\.(\d+)\.(\d+)/ or return { problem => 'failed' };
    # Older versions could take "/usage" for a question and spend tokens on it.
    return { problem => 'old' } if $a < 2 || $a == 2 && ($b < 1 || $b == 1 && $c < 273);
    # No hooks, so this run is not one more session.
    my $f = File::Temp->new(SUFFIX => '.json'); print $f '{"disableAllHooks":true}'; close $f;
    my $o = run(110, 'claude', '-p', '/usage', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config', '--settings', "$f");
    { out => text($o) };
}
sub codex_usage {
    my $dir = $ENV{CODEX_HOME} || "$home/.codex";
    return { problem => 'missing' } unless -d $dir;
    my @files;
    WALK: for my $day (reverse sort glob "\Q$dir\E/sessions/*/*/*") { push @files, glob "\Q$day\E/*.jsonl"; last WALK if @files >= 20 }
    my ($limits, @sessions);
    for my $f (sort { (stat $b)[9] <=> (stat $a)[9] } @files) {
        my $recent = time - (stat $f)[9] < 7200;
        last if !$recent && $limits;
        open(my $h, '<:raw', $f) or next;
        my $head = ''; for (1 .. 5) { my $l = <$h>; last unless defined $l; $head = $l if !$head && $l =~ /"session_meta"/ }
        my $size = -s $f; seek $h, most(0, $size - 400_000), 0;
        my ($line, $last); while (<$h>) { $line = $_ if /"token_count"/ && /"rate_limits"/; $last = $_ if /"event_msg"/ && /"(task|turn)_(started|complete)"|"turn_aborted"/ }
        close $h;
        $limits = eval { $reader->decode($line)->{payload}{rate_limits} } if !$limits && $line;
        next unless $recent && $last;
        my $e = eval { $reader->decode($last) } or next;
        my $cwd = $head ? eval { $reader->decode($head)->{payload}{cwd} } : '';
        my $since = ($e->{timestamp} || '') =~ /^(\d+)-(\d+)-(\d+)T(\d+):(\d+):(\d+)/ ? utc($1, $2, $3, $4, $5, $6) : (stat $f)[9];
        push @sessions, { id => 'codex:' . text(basename($f)), project => $cwd ? basename($cwd) : 'Codex', state => $e->{payload}{type} =~ /started$/ ? 'working' : 'done', since => $since * 1000 };
    }
    { limits => $limits, sessions => \@sessions };
}
sub utc { my ($y, $m, $d, $h, $mi, $s) = @_; $y-- if $m <= 2; my $n = 365 * $y + int($y / 4) - int($y / 100) + int($y / 400) + int((153 * ($m + ($m > 2 ? -3 : 9)) + 2) / 5) + $d - 719469; $n * 86400 + $h * 3600 + $mi * 60 + $s }

# ---- One order, from the phone or from the installed Phone Deck ----
my %taskIcons;
sub task_icon {
    my $f = shift or return '';
    if (!$taskIcons{$f}) { my $png = icon($f, 64); $taskIcons{$f} = { name => $png ? substr(sha1_hex($png), 0, 12) : '', data => $png ? encode_base64($png, '') : undef } }
    $taskIcons{$f}{name};
}
my $settingsUrl = '';
my %orders = (
    media => sub { { ok => yes(media_act($_[0]{action}, $_[0]{at})) } },
    audio => sub { my $o = shift; { ok => yes($o->{output} ? set_output($o->{output}) : set_volume($o->{target}, $o->{volume}, $o->{muted})) } },
    system => sub { { ok => yes(system_act($_[0]{action})) } },
    open => sub { { ok => yes(($_[0]{target} || '') =~ m{^https://} && open_target($_[0]{target})) } },
    'call-join' => sub {
        return { ok => yes(0) } unless ($_[0]{target} || '') =~ m{^https://};
        my $m = media(); media_act('toggle') if $m && $m->{playing};
        { ok => yes(open_target($_[0]{target})) };
    },
    call => sub { { ok => yes(0), result => 'no-call' } },
    settings => sub { { ok => yes($settingsUrl && open_target($settingsUrl)) } },
    options => sub { { apps => apps(), audio => audio() } },
    apps => sub { { list => apps() } },
    'open-app' => sub { my $t = $_[0]{target}; { ok => yes((grep { $_->{target} eq $t } @{ apps() }) && open_target($t)) } },
    icon => sub { my $p = icon($_[0]{target}, 256); { data => $p ? encode_base64($p, '') : undef } },
    kill => sub { { result => stop_proc($_[0]{pid}, $_[0]{started}) } },
    tasks => sub { { apps => [map { my %a = %$_; $a{icon} = task_icon(delete $a{file}); \%a } open_apps()], procs => \@allProcs } },
    'task-icon' => sub { my $v = $_[0]{v}; my ($hit) = grep { $_->{name} && $_->{name} eq $v } values %taskIcons; { data => $hit ? $hit->{data} : undef } },
    close => sub {
        my $o = shift;
        my ($a) = grep { $_->{pid} == $o->{pid} } open_apps();
        return { result => 'gone' } if !$a || abs($a->{started} - $o->{started}) > 1000;
        { result => quit_app($a->{pid}) ? 'ok' : 'failed' };
    },
    screens => sub { { list => screens(), mode => undef } },
    brightness => sub { { ok => yes(set_brightness($_[0]{id}, $_[0]{value})) } },
    'screens-off' => sub { { ok => yes(screens_off()) } },
    windows => sub { my $l = windows(); { list => $l ? [map { my %w = %$_; delete $w{file}; \%w } @$l] : undef } },
    window => sub { { ok => yes(window_act($_[0]{id}, $_[0]{action})) } },
    thumb => sub { { data => undef } },
    tabs => sub { { list => undef } },
    games => sub { { list => undef } },
    'game-cover' => sub { { data => undef } },
    speed => sub { { state => speed_state() } },
    'speed-start' => sub { { ok => yes(speed_start()) } },
    photos => sub { { result => photos($_[0]{folder}) } },
    photo => sub { { result => photo($_[0]{path}, $_[0]{max}) } },
    find => sub { { list => find_files($_[0]{query}) } },
    'open-found' => sub { { ok => yes(open_found($_[0]{path}, $_[0]{folder})) } },
    capture => sub { { result => capture($_[0]{id}) } },
    'capture-copy' => sub { { ok => yes(copy_capture($_[0]{id})) } },
    'clip-read' => \&clip_read,
    'clip-write' => sub { { ok => yes(clip_write($_[0]{text})) } },
    files => \&file_list,
    'file-put' => \&file_put,
    'file-get' => \&file_get,
    'open-folder' => sub { my $p = ($_[0]{which} || '') eq 'outbox' ? outbox() : do { make_path(inbox()); inbox() }; { ok => yes(open_target(text($p))) } },
    steps => sub { my $i = 0; for (@{ $_[0]{steps} || [] }) { $i++; return { ok => yes(0), step => $i } unless eval { step($_) } } { ok => yes(1), step => $i } },
    'profile-steps' => sub { my $n = 0; for (@{ $_[0]{steps} || [] }) { $n++ unless eval { step($_) } } { failed => $n } },
    claude => \&claude_usage,
    codex => \&codex_usage,
);
# These may take a while and leave nothing behind here: they run beside the readings.
my %aside = map { ($_ => 1) } qw(claude codex steps profile-steps photos photo);

# ---- For the installed Phone Deck ----
sub serve {
    $| = 1;
    my %more = (
        'audio-read' => sub { audio() },
        press => sub { yes(press($_[0]{keys})) },
        launch => sub { yes(open_target($_[0]{target})) },
        'open-apps' => sub { { list => [open_apps()] } },
        'close-app' => sub { yes(quit_app($_[0]{pid})) },
        'close-named' => sub { yes(quit_named($_[0]{name}) > 0) },
        'windows-all' => sub { { list => windows() } },
        watch => sub { watch($_[0]{net}, $_[0]{downloads}) },
        'media-read' => sub { media() },
        cover => sub { $cover },
    );
    while (defined(my $line = <STDIN>)) {
        my $o = eval { $reader->decode($line) };
        for (finished()) { speed_done($_->{result}) if $_->{id} eq 'speed' }
        speed_clock();
        my $do = $o && ($more{ $o->{do} || '' } || $orders{ $o->{do} || '' });
        my $a = $do ? eval { $do->($o) } : undef;
        print $json->encode($a), "\n";
    }
    exit 0;
}

# ---- Talking to the phone ----
# curl gets everything through its input, so the key never shows in the list of processes. The phone makes its own
# certificate: only that one, compared by the fingerprint of its key, is trusted.
sub quoted { my $s = bytes($_[0]); $s =~ s/([\\"])/\\$1/g; $s =~ s/\n/\\n/g; $s =~ s/\r/\\r/g; $s =~ s/\t/\\t/g; "\"$s\"" }
sub config { my ($o, $h) = @_; join '', (map { "$_ = " . quoted($o->{$_}) . "\n" } sort keys %$o), map { 'header = ' . quoted($_) . "\n" } @$h, 'Expect:' }
sub pinned { my %o = @_; (%o, url => "https://$link{host}:$link{port}$o{url}", pinnedpubkey => "sha256//$link{pin}", noproxy => '*') }
my @curl = ('curl', '-q', '-s', '-g', '--path-as-is', '--http1.1');
# Gives the status (0 when there was no answer) and what came back.
sub web {
    my ($o, $h, @more) = @_;
    my $pid = open2(my $out, my $in, @curl, @more, '-w', '\n%{http_code}', '-K', '-');
    binmode $_ for $in, $out;
    print $in config($o, $h); close $in;
    local $/; my $d = <$out>; close $out; waitpid $pid, 0;
    defined $d && $d =~ s/\n(\d{3})$// ? ($1 + 0, $d) : (0, '');
}
sub post {
    my ($path, $body, $secs) = @_;
    web({ pinned(url => $path), 'max-time' => $secs, 'data-raw' => $json->encode($body) }, ["X-DeskPilot-Key: $link{key}", 'Content-Type: application/json'], '-k');
}

# The settings page in this computer's browser. It listens only here (127.0.0.1) and passes each request to the phone
# through the same verified connection. The browser gets in only with the address this window prints, which has a secret.
sub answer { my ($c, $status, $extra, $body) = @_; print $c "HTTP/1.1 $status X\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: " . length($body) . "\r\nCache-Control: no-store\r\nConnection: close\r\n$extra\r\n$body"; }
sub bridge_one {
    my ($c, $port, $token) = @_;
    my $buf = '';
    alarm 30;
    while ($buf !~ /\r\n\r\n/) { return if length $buf > 16384 || !sysread $c, $buf, 4096, length $buf }
    my ($head, $body) = split /\r\n\r\n/, $buf, 2;
    my ($first, @lines) = split /\r\n/, $head;
    my ($method, $target) = split / /, $first;
    return unless defined $target && $method =~ /^[A-Z]+$/ && $target =~ m{^/};
    my %h = map { /^([^:]+):\s*(.*?)\s*$/ ? (lc $1 => $2) : () } @lines;
    # Another website cannot reach this through a made-up name (DNS rebinding).
    return answer($c, 403, '', 'forbidden') unless ($h{host} || '') =~ /^(127\.0\.0\.1|localhost):$port$/;
    return answer($c, 302, "Set-Cookie: dp=$token; Path=/; HttpOnly; SameSite=Strict\r\nLocation: /settings\r\n", '') if $target eq "/open/$token";
    return answer($c, 403, '', 'Phone Deck: abre la direccion que muestra la ventana de Terminal. / Open the address shown in the Terminal window.') if index($h{cookie} || '', "dp=$token") < 0;
    my $length = ($h{'content-length'} || 0) =~ /^(\d+)$/ ? $1 : 0;
    return if $length > 4 * 1024 * 1024;
    while (length $body < $length) { sysread($c, $body, $length - length $body, length $body) or return }
    alarm 0;
    my %o = (pinned(url => $target), request => $method);
    $o{'data-raw'} = $body if $length || $method =~ /^(POST|PUT|PATCH)$/;
    my $pid = open2(my $out, my $in, @curl, '-k', '-N', '-i', '-K', '-');
    binmode $_ for $in, $out;
    print $in config(\%o, ["X-DeskPilot-Key: $link{key}", $h{'content-type'} ? "Content-Type: $h{'content-type'}" : ()]); close $in;
    my $got = '';
    while ($got !~ /\r\n\r\n/) { if (!sysread $out, $got, 16384, length $got) { return answer($c, 502, '', '{"error":"phone"}') } }
    my ($top, $rest) = split /\r\n\r\n/, $got, 2;
    # One connection for each request; curl already put the pieces together.
    $top = join "\r\n", grep { !/^(connection|transfer-encoding|keep-alive):/i } split /\r\n/, $top;
    print $c "$top\r\nConnection: close\r\n\r\n$rest";
    my $n;
    while ($n = sysread $out, my $piece, 16384) { syswrite($c, $piece) or last }
    kill 'TERM', $pid;
}
sub bridge {
    my $server = IO::Socket::INET->new(Listen => 32, LocalAddr => '127.0.0.1', LocalPort => 0) or return;
    my $token = unpack 'H*', secret(16);
    my $port = $server->sockport;
    my $pid = fork;
    return unless defined $pid;
    if (!$pid) {
        $SIG{$_} = 'DEFAULT' for qw(INT TERM HUP);
        $SIG{CHLD} = 'IGNORE';
        while (1) {
            # The window that started it is gone.
            POSIX::_exit(0) if getppid() != $main;
            my $r = ''; vec($r, fileno $server, 1) = 1;
            next unless select $r, undef, undef, 2;
            my $c = $server->accept or next;
            my $one = fork;
            if (defined $one && !$one) { $SIG{CHLD} = 'DEFAULT'; close $server; $c->autoflush(1); binmode $c; eval { bridge_one($c, $port, $token) }; POSIX::_exit(0) }
            close $c;
        }
    }
    push @kids, $pid;
    $settingsUrl = "http://127.0.0.1:$port/open/$token";
}

my ($round, $lastGpu, $lastDisks, $lastAudio, $lastMedia, $lastMediaAt) = (0, undef, []);
my %needs = (net => 0, downloads => 0);
sub snapshot {
    $round++;
    my @c = $mac ? () : linux_cores();
    $cores = @c if @c;
    procs() if $mac || $round % 3 == 1;
    $lastGpu = gpu() if $round % 2 == 1;
    $lastDisks = disks() if $round % 30 == 1;
    # On a Mac each of these starts a program that takes a moment.
    $lastAudio = audio() if !$mac || $round % 2 == 1;
    if (!$mac || $round % 2 == 0) { $lastMedia = media(); $lastMediaAt = now_ms() }
    my $pct = $macCpu || 0;
    if (@c) { $pct = 0; $pct += $_ for @c; $pct /= @c }
    my $t = now_ms();
    my $m = $lastMedia ? { %$lastMedia } : undef;
    $m->{at} = least($m->{length}, $m->{at} + $t - $lastMediaAt) if $m && $m->{playing} && $m->{length};
    { t => $t, host => $hostName, os => $osName, uptime => uptime(), cpu => { name => $cpuName, pct => $pct, cores => [map { int($_ + .5) } @c], temp => cpu_temp() }, mem => mem(),
      gpu => $lastGpu, disks => $lastDisks, net => net(), ping => undef, procs => [@allProcs > 6 ? @allProcs[0 .. 5] : @allProcs], media => $m, weather => undef, audio => $lastAudio, obs => undef,
      game => undef, discord => undef, call => undef, levels => undef, fps => undef, watch => watch($needs{net}, $needs{downloads}), helperProblem => undef };
}

sub connect_phone {
    ($hostName, $osName, $cpuName) = (host_name(), os_name(), cpu_name());
    my $user = getpwuid($<) || '';
    my ($code) = post('/pc/hello', { host => $hostName, os => $osName, user => text($user), system => $mac ? 'mac' : 'linux' }, 8);
    if ($code != 200) { print "\n  $say{lost}\n"; exit 1 }
    bridge();
    $| = 1;
    print "\n  $say{connected}\n  $say{settings} $settingsUrl\n  $say{close}\n\n";
    linux_cores() unless $mac;
    sleep .3;
    my ($failed, $sentCover, @results) = (0, '');
    while (1) {
        for (finished()) { if ($_->{id} eq 'speed') { speed_done($_->{result}) } else { push @results, $_ } }
        speed_clock();
        my $began = time;
        my $busy = 0;
        my $body = { snapshot => snapshot(), results => [@results] };
        $body->{cover} = $cover if $cover && $cover->{name} ne $sentCover;
        my ($code, $text) = post('/pc/sync', $body, 8);
        my $a = $code == 200 ? eval { answer_of($text) } : undef;
        if ($a) {
            $failed = 0; @results = ();
            $sentCover = $body->{cover}{name} if $body->{cover};
            %needs = (net => $a->{watch}{net}, downloads => $a->{watch}{downloads});
            for my $c (@{ $a->{commands} || [] }) {
                if ($c->{type} eq 'bye') { print "  $say{bye}\n"; exit 0 }
                next unless $c->{type} eq 'order';
                my $o = $c->{order};
                my $do = $orders{ $o->{do} || '' } || sub { { ok => yes(0) } };
                if ($aside{ $o->{do} || '' }) { job($c->{id}, sub { $do->($o) }); next }
                push @results, { id => $c->{id}, result => (eval { $do->($o) } || { ok => yes(0) }) };
                $lastAudio = audio() if $o->{do} eq 'audio';
                $busy = 1;
            }
        } else {
            # The phone may be out of Wi-Fi for a moment; after a minute without it, the connection ends here too.
            $failed ||= time;
            if ($code == 401 || $code == 403 || time - $failed > 60) { print "  $say{lost}\n"; exit 1 }
            sleep 2;
        }
        # After an order the answer goes back at once, so the panel hears it right away.
        next if $busy;
        my $left = 1 - (time - $began);
        sleep $left if $left > 0;
    }
}
# A piece of a file is long, and Perl's own reader goes letter by letter: it is taken out first and put back after.
sub answer_of {
    my $t = shift;
    my @big;
    $t =~ s{"data":"([A-Za-z0-9+/=\\]{2000,})"}{push @big, $1; "\"data\":\"#$#big\""}ge;
    my $a = $reader->decode($t);
    for (@{ $a->{commands} || [] }) { my $o = $_->{order}; if ($o && ($o->{data} || '') =~ /^#(\d+)$/) { $o->{data} = $big[$1]; $o->{data} =~ s/\\//g } }
    $a;
}

$SIG{$_} = sub { exit 0 } for qw(INT TERM HUP);
# However it ends, nothing it started for the connection goes on alone.
END { if (defined $main && $$ == $main) { local $?; kill 'TERM', @kids if @kids } }
if (@ARGV && $ARGV[0] eq '--serve') { serve() } else { connect_phone() }
