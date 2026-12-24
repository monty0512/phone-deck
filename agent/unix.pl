# Phone Deck on Mac and Linux: what agent.ps1 and native-windows.cs do on Windows.
# With --serve the installed Phone Deck asks it for things, one line of JSON at a time. Otherwise the phone hands it
# out after `curl <phone>/<code> | sh`: it installs nothing, lives in that Terminal window and ends with it. Only if someone
# taps "Remember" on the phone does it leave a small starter here (remember); deleting the computer in the app takes it away.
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
# Two parts apart: Claude Code from the panel, and what only a Mac's own frameworks know. By command they come in the same download.
my $byCommand = $link{key} !~ /^\@\@/;
my %part = (crew => [4, 'crew.pl'], mac => [5, 'mac.js']);
$_ = $byCommand ? slurp("/dev/fd/$_->[0]") : dirname(__FILE__) . "/$_->[1]" for values %part;
sub part { my $p = $part{$_[0]}; $byCommand ? $p : slurp($p) }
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

my ($macPid, $macIn, $macOut, $macBad) = (0, undef, undef, 0);
my (%needed, $inJob, $why);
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
        # The helpers belong to the one that started them.
        ($macPid, $inJob, @kids) = (0, 1);
        my $a = eval { $do->() };
        mac_stop();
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

# What only macOS's own frameworks know: mac.js in the Mac's own osascript, which stays open and answers one line per question.
sub mac_stop { return unless $macPid; close $macIn; close $macOut; kill 'KILL', $macPid; waitpid $macPid, 0; my $p = $macPid; @kids = grep { $_ != $p } @kids; $macPid = 0 }
sub mac_ask {
    my ($o, $secs) = @_;
    return undef unless $mac;
    if (!$macPid) {
        # Started again and again it would only waste time.
        return undef if time < $macBad;
        $macBad = time + 5;
        $macPid = eval { open2($macOut, $macIn, 'osascript', '-l', 'JavaScript', '-e', part('mac'), 'serve') } or return undef;
        push @kids, $macPid;
        binmode $_ for $macIn, $macOut; $macIn->autoflush(1); $macOut->blocking(0);
    }
    print $macIn $json->encode($o), "\n" or do { mac_stop(); return undef };
    my $line = line_from($macOut, $secs || 5);
    if (!defined $line) { mac_stop(); return undef }
    my $a = eval { $reader->decode($line) };
    ref $a ? $a : undef;
}
# One line of what a program writes, or undef when it takes too long or ends.
sub line_from {
    my ($h, $secs) = @_;
    my ($buf, $until) = ('', time + $secs);
    while ($buf !~ /\n/) {
        my $left = $until - time;
        return undef if $left <= 0;
        my $bits = ''; vec($bits, fileno $h, 1) = 1;
        select $bits, undef, undef, $left;
        my $got = sysread $h, $buf, 65536, length $buf;
        return undef if defined $got && !$got;
    }
    $buf =~ s/\n.*//s;
    $buf;
}
# macOS lets a program do these only when its user says so. It is asked for once, and said in this window.
sub need {
    my $what = shift;
    $why = $what;
    # Said by the one that stays, or it would be said every time.
    return if $inJob || $needed{$what}++;
    mac_ask({ do => 'allow', what => $what }, 5);
    return unless $byCommand;
    my $es = $link{lang} ne 'en';
    my %where = $es ? (access => 'Accesibilidad', screen => "Grabaci\xc3\xb3n de pantalla y audio del sistema", sound => "Grabaci\xc3\xb3n de pantalla y audio del sistema") : (access => 'Accessibility', screen => 'Screen & System Audio Recording', sound => 'Screen & System Audio Recording');
    my %for = $es ? (access => 'usar los atajos de teclado y manejar las ventanas', screen => 'ver las miniaturas de las ventanas y capturar la pantalla', sound => "que el visualizador oiga la m\xc3\xbasica") : (access => 'use keyboard shortcuts and control windows', screen => 'see window pictures and take screenshots', sound => 'let the visualizer hear the music');
    print $es ? "  Para $for{$what}, permite Terminal en:\n  Ajustes del Sistema > Privacidad y seguridad > $where{$what}\n" : "  To $for{$what}, allow Terminal in:\n  System Settings > Privacy & Security > $where{$what}\n";
    # macOS does not offer Terminal by itself in this list.
    print $es ? "  En la lista de abajo, \"Solo grabaci\xc3\xb3n de audio del sistema\", pulsa + y elige\n  Aplicaciones > Utilidades > Terminal.\n" : "  In the list below, \"System Audio Recording Only\", press + and choose\n  Applications > Utilities > Terminal.\n" if $what eq 'sound';
    print $es ? "  Despu\xc3\xa9s cierra Terminal del todo (Cmd+Q) y conecta otra vez.\n\n" : "  Then quit Terminal (Cmd+Q) and connect again.\n\n" if $what ne 'access';
    print "\n" if $what eq 'access';
}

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

# How full the battery is and whether it is plugged in; nothing on a computer without one.
sub battery {
    if ($mac) {
        my $t = run(3, 'pmset', '-g', 'batt') || '';
        return $t =~ /InternalBattery.*?(\d+)%/s ? { pct => $1 + 0, charging => yes($t =~ /'AC Power'/) } : undef;
    }
    for my $d (glob '/sys/class/power_supply/BAT*') {
        my $pct = line_of("$d/capacity");
        return { pct => $pct + 0, charging => yes((line_of("$d/status") || '') =~ /^(Charging|Full|Not charging)$/) } if defined $pct && $pct =~ /^\d+$/;
    }
    undef;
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
        my $d = mac_ask({ do => 'sound' }, 3) || {};
        # A screen or an interface with its own knob says "missing value".
        return { master => $vol =~ /^\d+$/ ? { volume => $vol + 0, muted => yes($muted eq 'true') } : undef, mic => $mic, apps => [], outputs => $d->{outputs} || [], mics => $d->{inputs} || [], settings => yes(1) };
    }
    return undef unless have('pactl');
    my $info = pactl('info') or return undef;
    my ($sinks, $sources, $inputs) = map { pactl('list', $_) || [] } qw(sinks sources sink-inputs);
    my ($sink) = grep { $_->{name} eq ($info->{default_sink_name} || '') } @$sinks;
    my ($source) = grep { $_->{name} eq ($info->{default_source_name} || '') } @$sources;
    my (@apps, %seen);
    for (@$inputs) { my $id = sound_app($_); next if !$id || $seen{$id}++; push @apps, { id => $id, name => $_->{properties}{'application.name'} || $id, %{ level($_) } } }
    { master => $sink ? level($sink) : undef, mic => $source && $source->{name} !~ /\.monitor$/ ? level($source) : undef, apps => \@apps,
      outputs => [map { { id => $_->{name}, name => $_->{description} || $_->{name}, current => yes($sink && $_->{name} eq $sink->{name}) } } @$sinks],
      # What a speaker plays can be recorded too; it is no microphone.
      mics => [map { { id => $_->{name}, name => $_->{description} || $_->{name}, current => yes($source && $_->{name} eq $source->{name}) } } grep { $_->{name} !~ /\.monitor$/ } @$sources] };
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
# $kind: output or input. Apps that use the usual one change at once.
sub set_device {
    my ($kind, $id) = @_;
    return 0 unless defined $id && !ref $id && length $id;
    return (mac_ask({ do => 'sound', $kind => "$id" }, 5) || {})->{ok} ? 1 : 0 if $mac;
    works(3, 'pactl', $kind eq 'input' ? 'set-default-source' : 'set-default-sink', $id);
}
sub set_output { set_device('output', $_[0]) }
sub sound_settings { $mac && works(5, 'open', 'x-apple.systempreferences:com.apple.preference.sound?input') }

# ---- What is playing ----
my @mpris = ('/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player');
my ($player, $trackId, $coverKey, $cover) = ('', '', '', undef);

sub mac_player {
    my %on;
    for (split /\n/, run(3, 'ps', '-axo', 'comm=') || '') { $on{$1} = 1 if m{/(Spotify|Music)\.app/Contents/MacOS/\1$} }
    grep { $on{$_} } qw(Spotify Music);
}
# Older Macs, and players macOS says nothing of: asked one by one. The Mac asks its user once whether Terminal may control
# the player, so this waits aside for the answer as long as it takes.
my ($askedAt, $asking, $told, $artFor, $artIs, $artTries) = (0, 0, undef, '', '', 0);
sub ask_players {
    my @paused;
    for my $app (mac_player()) {
        my $long = $app eq 'Spotify' ? '(duration of t)' : '((duration of t) * 1000)';
        my $o = osa(80, "tell application \"$app\"", 'set s to player state as text', 'if s is "stopped" then return ""', 'set t to current track', 'set d to (character id 31)',
            "return s & d & (name of t) & d & (artist of t) & d & (album of t) & d & ((round $long) as text) & d & ((round (player position * 1000)) as text)"
            . ($app eq 'Spotify' ? ' & d & (shuffling as text) & d & (repeating as text)' : ' & d & (shuffle enabled as text) & d & (song repeat as text)'), 'end tell');
        return { denied => 1 } unless defined $o;
        my ($s, $title, $artist, $album, $length, $at, $mix, $again) = split /\x1f/, $o;
        next unless defined $title;
        s/\D//g for $length, $at;
        my $m = { title => $title, artist => $artist, album => $album, playing => yes($s eq 'playing'), length => ($length || 0) + 0, at => ($at || 0) + 0, app => $app, when => now_ms(),
            shuffle => defined $mix ? yes($mix eq 'true') : undef, repeat => defined $again ? { true => 'all', false => 'off', all => 'all', one => 'one', off => 'off' }->{$again} : undef };
        return { media => $m } if $s eq 'playing';
        push @paused, $m;
    }
    { media => $paused[0] };
}
sub mac_done {
    my ($id, $r) = @_;
    if ($id eq 'players') { $asking = 0; $told = $r->{media}; $askedAt = time + ($r->{denied} || $r->{problem} ? 60 : 0) }
}
sub mac_media {
    my $m = mac_ask({ do => 'media' }, 4);
    if (!$m || !$m->{title}) {
        $m = undef;
        if (mac_player()) {
            if (!$asking && time - $askedAt >= 2) { $asking = 1; $askedAt = time; job('players', \&ask_players) }
            if ($told) { $m = { %$told }; $m->{at} = $m->{at} + now_ms() - $m->{when} if $m->{playing}; $m->{at} = $m->{length} if $m->{length} && $m->{at} > $m->{length} }
        } else { $told = undef }
        return undef unless $m;
    }
    my $app = $m->{app} || '';
    $player = $app;
    my $song = join "\x1f", $app, map { defined $m->{$_} ? $m->{$_} : '' } qw(title artist album);
    ($artFor, $artIs, $artTries) = ($song, '', 0) if $song ne $artFor;
    if (!$artIs) {
        # The picture may come a moment after the song. When there is none, the app's own icon.
        my $r = mac_ask({ do => 'art' }, 4) || {};
        if ($r->{data} && $r->{title} eq $m->{title}) { $artIs = "data:image/jpeg;base64,$r->{data}" } elsif (++$artTries >= 5) { $artIs = 'icon' }
    }
    { title => $m->{title}, artist => $m->{artist}, album => $m->{album}, playing => yes($m->{playing}), length => $m->{length}, at => $m->{at}, seek => yes($m->{length}), source => $app, art => $artIs eq 'icon' ? "app:$app" : $artIs,
        shuffle => $m->{shuffle}, repeat => $m->{repeat} };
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
        my ($mix) = prop($who, 'Shuffle');
        my ($again) = prop($who, 'LoopStatus');
        my $length = ($v->('mpris:length') || 0) / 1000;
        my $m = { title => $v->('xesam:title'), artist => $v->('xesam:artist'), album => $v->('xesam:album'), playing => yes($state eq 'Playing'), length => int $length,
            at => int(($at || 0) / 1000), seek => yes($seek && $length > 0), source => $who =~ /MediaPlayer2\.([^.]+)/ ? $1 : '', art => $v->('mpris:artUrl'), who => $who, track => $v->('mpris:trackid'),
            shuffle => defined $mix ? yes($mix) : undef, repeat => $again ? { None => 'off', Playlist => 'all', Track => 'one' }->{$again} : undef };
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
        elsif ($art =~ m{^app:(.+)}) { my $t = app_like($1); $data = icon($t, 512) if $t }
        elsif ($art =~ m{^data:image/[\w+.-]+;base64,(.+)}s) { $data = decode_base64($1) }
        $cover = { name => substr(sha1_hex($data), 0, 16), data => encode_base64($data, '') } if $data;
    }
    $m->{cover} = $art && $cover ? $cover->{name} : undef;
    $m;
}
sub media_act {
    my ($action, $at, $mode) = @_;
    $mode = '' unless defined $mode;
    media() unless $player;
    return 0 unless $player;
    if ($mac) {
        my $r = mac_ask({ do => 'media-act', action => $action, at => $at, mode => $mode }, 4);
        return 1 if $r && $r->{ok};
        return 0 unless $player =~ /^(Spotify|Music)$/;
        my $app = $player eq 'Spotify';
        my $do = $action eq 'shuffle' ? 'set ' . ($app ? 'shuffling' : 'shuffle enabled') . ' to ' . ($mode eq 'on' ? 'true' : 'false')
            : $action eq 'repeat' ? ($app ? 'set repeating to ' . ($mode eq 'off' ? 'false' : 'true') : "set song repeat to $mode")
            : { toggle => 'playpause', next => 'next track', previous => 'previous track', seek => 'set player position to ' . sprintf('%.1f', ($at || 0) / 1000) }->{$action} or return 0;
        return defined osa(8, "tell application \"$player\" to $do") ? 1 : 0;
    }
    if ($action eq 'seek') { return $trackId && works(3, 'busctl', '--user', 'call', $player, @mpris, 'SetPosition', 'ox', $trackId, int(($at || 0) * 1000)) }
    if ($action eq 'shuffle') { return works(3, 'busctl', '--user', 'set-property', $player, @mpris, 'Shuffle', 'b', $mode eq 'on' ? 'true' : 'false') }
    if ($action eq 'repeat') { return works(3, 'busctl', '--user', 'set-property', $player, @mpris, 'LoopStatus', 's', { all => 'Playlist', one => 'Track' }->{$mode} || 'None') }
    my $do = { toggle => 'PlayPause', next => 'Next', previous => 'Previous' }->{$action} or return 0;
    works(3, 'busctl', '--user', 'call', $player, @mpris, $do);
}

# ---- Keys ----
my %x11 = (win => 'super', enter => 'Return', esc => 'Escape', tab => 'Tab', space => 'space', backspace => 'BackSpace', delete => 'Delete', insert => 'Insert', home => 'Home', end => 'End',
    pageup => 'Prior', pagedown => 'Next', left => 'Left', up => 'Up', right => 'Right', down => 'Down', printscreen => 'Print', plus => 'plus', '-' => 'minus', ',' => 'comma', '.' => 'period');
my %macKeys = (enter => 36, tab => 48, space => 49, backspace => 51, esc => 53, home => 115, pageup => 116, delete => 117, end => 119, pagedown => 121, left => 123, right => 124, down => 125, up => 126,
    f1 => 122, f2 => 120, f3 => 99, f4 => 118, f5 => 96, f6 => 97, f7 => 98, f8 => 100, f9 => 101, f10 => 109, f11 => 103, f12 => 111);
# The keys a Mac uses for what these do on Windows. Besides, Ctrl with a letter is Command there.
my %twinKeys = ('alt+tab' => 'win+tab', 'alt+f4' => 'win+q', 'ctrl+f4' => 'win+w', 'win+d' => 'f11', 'win+l' => 'ctrl+win+q', 'win+tab' => 'ctrl+up', 'shift+win+s' => 'shift+win+4', 'printscreen' => 'shift+win+3',
    'win+printscreen' => 'shift+win+3', 'alt+printscreen' => 'shift+win+4', 'f5' => 'win+r', 'ctrl+f5' => 'shift+win+r', 'f11' => 'ctrl+win+f', 'alt+enter' => 'ctrl+win+f', 'ctrl+y' => 'shift+win+z', 'ctrl+win+left' => 'ctrl+left', 'ctrl+win+right' => 'ctrl+right',
    'ctrl+home' => 'win+up', 'ctrl+end' => 'win+down', 'ctrl+left' => 'alt+left', 'ctrl+right' => 'alt+right', 'ctrl+backspace' => 'alt+backspace');
# Where each letter is on an American keyboard; mac.js finds the place it has on this one.
my %macPlace = do { my $k = 0; map { ($_ => $k++) } split //, "asdfhgzxcv\0bqweryt123465=97-80]ou[ip\0lj'k;\\,/nm." };
sub press {
    my @parts = map { s/^\s+|\s+$//gr } split /\+/, lc(defined $_[0] ? $_[0] : '');
    my $key = pop @parts;
    return 0 if !defined $key || grep { !/^(ctrl|shift|alt|win)$/ } @parts;
    return 0 unless $key =~ /^[a-z0-9]$/ || $key =~ /^f([1-9]|1\d|2[0-4])$/ || $x11{$key} && $key ne 'win';
    if ($mac) {
        return open_target('/System/Library/CoreServices/Finder.app') if $key eq 'e' && "@parts" eq 'win';
        my $twin = $twinKeys{ join '+', sort(@parts), $key };
        if ($twin) { @parts = split /\+/, $twin; $key = pop @parts }
        elsif ($key =~ /^[a-z0-9]$/ && !grep { $_ eq 'win' } @parts) { @parts = map { $_ eq 'ctrl' ? 'win' : $_ } @parts }
        $key = '=' if $key eq 'plus';
        my $code = defined $macKeys{$key} ? $macKeys{$key} : $macPlace{$key};
        return 0 unless defined $code;
        my $r = mac_ask({ do => 'key', code => $code, char => $key =~ /^[a-z]$/ ? $key : '', mods => [@parts] }, 5) || {};
        need('access') if $r->{access};
        return $r->{ok} ? 1 : 0;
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
    if ($mac) {
        # The Finder lives apart, and so does Safari on newer Macs, where the folder does not list it.
        for my $f ('/System/Library/CoreServices/Finder.app', '/Applications/Safari.app') { push @list, { name => basename($f, '.app'), target => $f } if -e $f && !grep { $_->{target} eq $f } @list }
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

# Buttons are the same for every computer, so one made for Windows opens here the app with the same name.
my @twins = (['explorer', 'explorador de archivos', 'file explorer', 'finder', 'files', 'archivos'], ['ms settings', 'configuracion', 'settings', 'ajustes', 'system settings', 'system preferences'],
    ['cmd', 'powershell', 'pwsh', 'wt', 'windows powershell', 'windows terminal', 'simbolo del sistema', 'command prompt', 'terminal'], ['notepad', 'bloc de notas', 'textedit', 'gedit', 'text editor'],
    ['calc', 'calculadora', 'calculatorapp', 'calculator'], ['taskmgr', 'administrador de tareas', 'task manager', 'activity monitor', 'system monitor'], ['msedge', 'edge', 'microsoft edge'], ['chrome', 'google chrome'],
    ['brave', 'brave browser'], ['code', 'vs code', 'visual studio code'], ['winword', 'word', 'microsoft word'], ['excel', 'microsoft excel'], ['powerpnt', 'powerpoint', 'microsoft powerpoint'], ['outlook', 'olk', 'microsoft outlook'],
    ['ms teams', 'teams', 'microsoft teams'], ['zoom', 'zoom workplace', 'zoom us'], ['snippingtool', 'recortes', 'snipping tool', 'screenshot'], ['fotos', 'microsoft photos', 'photos'], ['camara', 'windowscamera', 'camera', 'photo booth'],
    ['correo', 'mail', 'hxoutlook'], ['calendario', 'calendar'], ['reloj', 'clock'], ['wmplayer', 'reproductor multimedia', 'media player', 'quicktime player'], ['obs64', 'obs studio', 'obs'], ['epicgameslauncher', 'epic games launcher'], ['spotify'], ['steam']);
sub plain_name {
    my $n = lc text($_[0]);
    $n =~ tr/\x{e1}\x{e9}\x{ed}\x{f3}\x{fa}\x{fc}\x{f1}/aeiouun/;
    $n =~ s/^.*[\\\/!]//; $n =~ s/\.(lnk|exe|app|desktop|url|appref-ms)$//; $n =~ s/[^\p{L}\p{N}]+/ /g; $n =~ s/^ | $//g;
    $n;
}
# Every name one app may have, the given ones first.
sub names_of { my %seen; my @n = grep { length && !$seen{$_}++ } map { plain_name($_) } grep { defined } @_; for my $n (@n[0 .. $#n]) { for my $t (@twins) { push @n, grep { !$seen{$_}++ } @$t if grep { $_ eq $n } @$t } } @n }
my ($appsKept, $appsAt) = (undef, 0);
sub app_like {
    my @names = names_of(@_) or return undef;
    ($appsKept, $appsAt) = (apps(), time) if !$appsKept || time - $appsAt > 60;
    my @all = map { [$_->{target}, plain_name($_->{name}), plain_name($_->{target})] } @$appsKept;
    for my $n (@names) { for (@all) { return $_->[0] if $_->[1] eq $n || $_->[2] eq $n } }
    for my $n (grep { length > 3 } @names) { for (@all) { return $_->[0] if index(" $_->[1] ", " $n ") >= 0 || length $_->[1] > 3 && index(" $n ", " $_->[1] ") >= 0 } }
    undef;
}
sub foreign { $_[0] =~ m{^([A-Za-z]:[\\/]|\\\\|shell:|ms-settings:|%\w+%)} || $_[0] =~ /\.(lnk|exe)$/i || $_[0] =~ m{^/.+\.(app|desktop)$} && !-e bytes($_[0]) }
sub open_app {
    my ($t, $name) = map { defined $_ ? $_ : '' } @_[0, 1];
    return open_target($t) unless foreign($t);
    # The user's own folders have the same place on every computer.
    if ($t =~ m{^[A-Za-z]:[\\/]Users[\\/][^\\/]+(?:[\\/]OneDrive)?(?:[\\/](Desktop|Documents|Downloads|Music|Pictures|Videos)((?:[\\/].*)?))?$}i) {
        my ($where, $rest) = (ucfirst lc($1 || ''), defined $2 ? $2 : '');
        $where = 'Movies' if $mac && $where eq 'Videos';
        $rest =~ s{\\}{/}g;
        my $path = "$home/$where$rest"; $path =~ s{/+$}{};
        return open_target(text($path)) if -e bytes($path);
    }
    my $app = app_like($name, $t =~ /^ms-settings:/ ? 'ms-settings' : $t);
    if (!$app) { $why = 'no-app'; return 0 }
    open_target($app);
}

# A picture of an app as PNG.
sub icon {
    my ($t, $size) = (bytes($_[0]), $_[1] || 256);
    if (foreign(text($t))) { $t = bytes(app_like(text($t))) or return undef }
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
    return ((mac_ask({ do => 'quit', pid => $a->{pid} }, 5) || {})->{ok} ? 1 : 0) if $mac;
    my $n = 0;
    for (wm_windows()) { $n++ if $_->{pid} == $_[0] && works(3, 'wmctrl', '-ic', wm_id($_->{id})) }
    $n > 0;
}
sub quit_named { my $n = lc(defined $_[0] ? $_[0] : ''); my $done = 0; my @n = names_of($n); for my $a (open_apps()) { $done++ if (lc $a->{name} eq $n || grep { $_ eq plain_name($a->{name}) } @n) && quit_app($a->{pid}) } $done }

sub front_window { my $o = $mac || !$ENV{DISPLAY} ? undef : run(2, 'xdotool', 'getactivewindow'); defined $o && $o =~ /(\d+)/ ? $1 : 0 }
sub front {
    if ($mac) { my $asn = run(2, 'lsappinfo', 'front') || return ''; $asn =~ s/\s+$//; return (run(2, 'lsappinfo', 'info', '-only', 'name', $asn) || '') =~ /="([^"]*)"/ ? text($1) : '' }
    my $w = front_window() or return '';
    my $pid = run(2, 'xdotool', 'getwindowpid', $w) || return '';
    $pid =~ s/\D//g;
    text(line_of("/proc/$pid/comm") || '');
}
my (%macWindows, $windowsProblem, $noPictures);
sub mac_windows {
    my $r = mac_ask({ do => 'windows' }, 6);
    return undef unless $r && ref $r->{list} eq 'ARRAY';
    $windowsProblem = $r->{access} ? undef : 'access';
    $noPictures = !$r->{screen};
    need('access') unless $r->{access};
    need('screen') unless $r->{screen};
    %macWindows = map { ($_->{id} => $_) } @{ $r->{list} };
    # This Terminal window holds the connection.
    [grep { !($byCommand && $_->{app} =~ /^(Terminal|iTerm2)$/ && $_->{title} =~ /perl|osascript|curl|Phone Deck/) } @{ $r->{list} }];
}
# Asked from the phone: the page of System Settings where that permission is given. Only the person at the Mac can give it.
sub open_privacy {
    my %page = (access => 'Privacy_Accessibility', screen => 'Privacy_ScreenCapture');
    my $p = $mac && $page{ $_[0] || '' } or return 0;
    # Asking puts this program in the list, so there is something to turn on.
    mac_ask({ do => 'allow', what => $_[0] }, 5);
    works(5, 'open', "x-apple.systempreferences:com.apple.preference.security?$p");
}
sub windows {
    return mac_windows() if $mac;
    return undef if !have('wmctrl') || !defined run(3, 'wmctrl', '-m');
    my $front = front_window();
    [map {
        my $state = have('xprop') ? run(2, 'xprop', '-id', wm_id($_->{id}), '_NET_WM_STATE') || '' : '';
        { id => $_->{id}, pid => $_->{pid}, title => $_->{title}, app => $_->{name}, exe => $_->{name}, file => text($desktop{lc $_->{name}} || ''), icon => '', screen => '',
          min => yes($state =~ /HIDDEN/), max => yes($state =~ /MAXIMIZED_VERT/ && $state =~ /MAXIMIZED_HORZ/), front => yes($front && $_->{id} == $front) }
    } grep { ($ENV{WINDOWID} || 0) != $_->{id} } wm_windows()];
}
sub window_act {
    my ($id, $act) = @_;
    if ($mac) {
        return 0 unless defined $id && $id =~ /^\d+$/;
        mac_windows() unless $macWindows{$id};
        my $w = $macWindows{$id} || {};
        my $r = mac_ask({ do => 'window', id => $id, action => $act, pid => $w->{pid}, title => $w->{title} }, 6) || {};
        need('access') if $r->{access};
        return $r->{ok} ? 1 : 0;
    }
    return 0 unless defined $id && grep { $_->{id} eq $id } wm_windows();
    my $n = $id;
    $id = wm_id($id);
    return works(3, 'wmctrl', '-ia', $id) if $act eq 'focus';
    return works(3, 'wmctrl', '-ic', $id) if $act eq 'close';
    return works(3, 'xdotool', 'windowminimize', $n) if $act eq 'min';
    return works(3, 'wmctrl', '-ir', $id, '-b', ($act eq 'max' ? 'add' : 'remove') . ',maximized_vert,maximized_horz') && works(3, 'wmctrl', '-ia', $id) if $act eq 'max' || $act eq 'restore';
    0;
}

# A picture of a window, and the tabs of a browser's. Their pictures need a permission; the tabs, that the Mac's user lets this window control the browser.
sub thumb {
    my ($id, $width) = @_;
    return undef unless $mac && defined $id && $id =~ /^\d+$/;
    my $dir = File::Temp->newdir;
    my $f = "$dir/w.jpg";
    works(8, 'screencapture', '-x', '-o', '-t', 'jpg', '-l', $id, $f) && -s $f or return undef;
    run(5, 'sips', '-Z', least(1600, most(100, int($width || 480))), $f);
    slurp($f);
}
my %browsers = ('Safari' => 1, 'Google Chrome' => 1, 'Microsoft Edge' => 1, 'Brave Browser' => 1, 'Vivaldi' => 1, 'Opera' => 1, 'Chromium' => 1, 'Google Chrome Beta' => 1);
sub tabs {
    my ($id, $do, $i, $name) = @_;
    mac_windows() if $mac && defined $id && !$macWindows{$id};
    my $w = $mac && defined $id ? $macWindows{$id} : undef;
    return undef unless $w && $browsers{$w->{app}};
    # On its own: the first time it waits for the answer of whoever is at the Mac.
    my $o = run(60, 'osascript', '-l', 'JavaScript', '-e', part('mac'), 'tabs', $json->encode({ app => $w->{app}, title => $w->{title}, x => $w->{x}, y => $w->{y}, w => $w->{w}, h => $w->{h}, action => $do || '', i => $i, name => $name }));
    $o ? eval { $reader->decode($o) } : undef;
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

# ---- Games: Steam's; on a Mac also Epic's, Riot's and the ones from the App Store ----
sub steam_root { my ($r) = grep { -d "$_/steamapps" } $mac ? "$home/Library/Application Support/Steam" : ("$home/.local/share/Steam", "$home/.steam/steam", "$home/.var/app/com.valvesoftware.Steam/.local/share/Steam", "$home/snap/steam/common/.local/share/Steam"); $r }
# The quoted keys and values of a Steam .vdf/.acf file, with the path of blocks each one is in.
sub vdf {
    my ($text, @path, $key, @all) = (slurp($_[0]) || '');
    while ($text =~ /"((?:[^"\\]|\\.)*)"|([{}])/g) {
        if ($2) { if ($2 eq '{') { push @path, defined $key ? $key : ''; $key = undef } else { pop @path } next }
        my $v = $1 =~ s/\\\\/\\/gr;
        if (!defined $key) { $key = $v; next }
        push @all, [@path, $key, $v]; $key = undef;
    }
    @all;
}
my ($games, $gamesAt, %epic, %gameFolder, %gameIcon, $riot) = (undef, 0);
sub steam_games {
    my $root = steam_root() or return;
    my (@libs, %played, %minutes, %seen, @list) = ($root);
    push @libs, map { bytes($_->[-1]) } grep { $_->[-2] eq 'path' } vdf("$root/steamapps/libraryfolders.vdf");
    # Hours played and when, from the most recent user's settings.
    my ($config) = sort { (stat $b)[9] <=> (stat $a)[9] } glob "\Q$root\E/userdata/*/config/localconfig.vdf";
    if ($config) { for (vdf($config)) { next unless @$_ > 3 && lc $_->[-4] eq 'apps' && $_->[-1] =~ /^\d+$/; $played{$_->[-3]} = $_->[-1] if $_->[-2] eq 'LastPlayed'; $minutes{$_->[-3]} = $_->[-1] if $_->[-2] eq 'Playtime' } }
    for my $lib (@libs) {
        for my $f (glob "\Q$lib\E/steamapps/appmanifest_*.acf") {
            my %k = map { ($_->[1] => $_->[2]) } grep { @$_ == 3 } vdf($f);
            my ($id, $name) = @k{qw(appid name)};
            next if !$id || !defined $name || $id eq '228980' || $seen{$id}++ || $name =~ /Redistributable|Steamworks|Proton|Steam Linux Runtime/i;
            $gameFolder{"steam:$id"} = "$lib/steamapps/common/$k{installdir}/" if $k{installdir};
            push @list, { id => "steam:$id", store => 'steam', app => $id, name => text($name), played => most($k{LastPlayed} || 0, $played{$id} || 0) * 1000, minutes => ($minutes{$id} || 0) + 0 };
        }
    }
    @list;
}
sub epic_games {
    my @list;
    return unless $mac;
    for my $f (glob "\Q$home\E/Library/Application\\ Support/Epic/EpicGamesLauncher/Data/Manifests/*.item") {
        my $e = eval { $reader->decode(slurp($f)) } or next;
        next if !$e->{AppName} || !$e->{DisplayName} || !grep { $_ eq 'games' } @{ $e->{AppCategories} || [] };
        my $id = "epic:$e->{AppName}";
        $epic{$id} = join ':', map { defined $_ ? $_ : '' } @$e{qw(CatalogNamespace CatalogItemId AppName)};
        $gameFolder{$id} = bytes("$e->{InstallLocation}/") if $e->{InstallLocation};
        push @list, { id => $id, store => 'epic', app => $e->{AppName}, name => $e->{DisplayName}, played => (stat $f)[9] * 1000, minutes => 0 };
    }
    @list;
}
# Riot's client keeps a folder for every game it knows, installed or not.
sub riot_games {
    return unless $mac;
    my $root = $ENV{PHONEDECK_RIOT} || '/Users/Shared/Riot Games';
    my $c = eval { $reader->decode(slurp("$root/RiotClientInstalls.json")) } or return;
    ($riot) = grep { defined && -e bytes($_) } @$c{qw(rc_live rc_default)};
    return unless $riot;
    my (@list, %known) = ();
    @known{qw(valorant league_of_legends teamfighttactics bacon lion)} = ('VALORANT', 'League of Legends', 'Teamfight Tactics', 'Legends of Runeterra', '2XKO');
    for my $d (glob "\Q$root\E/Metadata/*") {
        my ($product, $line) = basename($d) =~ /^(\w+)\.(\w+)$/ or next;
        my ($folder) = (slurp("$d/$product.$line.product_settings.yaml") || '') =~ /product_install_full_path:\s*"([^"]+)"/ or next;
        next unless -d $folder;
        my $id = "riot:$product.$line";
        $gameFolder{$id} = "$folder/"; $gameIcon{$id} = $folder if $folder =~ /\.app$/;
        push @list, { id => $id, store => 'riot', app => "$product.$line", name => ($known{$product} || join ' ', map { ucfirst } split /_/, $product) . ($line eq 'live' ? '' : ' (' . uc($line) . ')'), played => 0, minutes => 0 };
    }
    @list;
}
sub store_games {
    return unless $mac;
    my @list;
    for my $f (split /\n/, run(6, 'mdfind', '-attr', 'kMDItemLastUsedDate', 'kMDItemContentType == "com.apple.application-bundle" && kMDItemAppStoreCategoryType == "public.app-category.*games"') || '') {
        my ($p, $used) = $f =~ m{^(/(?:System/)?Applications/.+\.app|\Q$home\E/Applications/.+\.app)\s+kMDItemLastUsedDate = (.*)$} or next;
        next if $p =~ m{/(Steam|Epic Games Launcher|Games|Game Center)\.app$};
        my $app = '' . hex(substr sha1_hex($p), 0, 7);
        $gameFolder{"app:$app"} = "$p/"; $gameIcon{"app:$app"} = $p;
        push @list, { id => "app:$app", store => 'app', app => $app, name => text(basename($p, '.app')), played => $used =~ /^(\d+)-(\d+)-(\d+) (\d+):(\d+):(\d+)/ ? utc($1, $2, $3, $4, $5, $6) * 1000 : 0, minutes => 0 };
    }
    @list;
}
# Read again at most once a minute.
sub games {
    return $games if $games && time - $gamesAt < 60;
    $gamesAt = time;
    $games = [sort { $b->{played} <=> $a->{played} || lc $a->{name} cmp lc $b->{name} } map { my $from = $_; eval { $from->() } } \&steam_games, \&epic_games, \&riot_games, \&store_games];
}
sub game_cover {
    my $id = defined $_[0] ? $_[0] : '';
    my ($app) = $id =~ /^steam:(\d{1,10})$/;
    my $root = defined $app && steam_root();
    if ($root) {
        my $cache = "$root/appcache/librarycache";
        for my $n (qw(library_600x900.jpg library_capsule.jpg library_header.jpg header.jpg)) { for (glob "{\Q$cache/${app}_$n\E,\Q$cache/$app/$n\E,\Q$cache/$app\E/*/$n}") { return slurp($_) if -s $_ && -s _ < 2e6 } }
    }
    games() unless $gameIcon{$id};
    $gameIcon{$id} ? icon(text($gameIcon{$id}), 512) : undef;
}
# Only what is in the list, through its own store.
sub game_launch {
    my $id = defined $_[0] ? $_[0] : '';
    my ($g) = grep { $_->{id} eq $id } @{ games() } or return 0;
    return open_target("steam://rungameid/$g->{app}") if $g->{store} eq 'steam';
    return open_target(text($gameIcon{$id})) if $g->{store} eq 'app';
    if ($g->{store} eq 'riot') { my ($product, $line) = split /\./, $g->{app}; return launch($riot, "--launch-product=$product", "--launch-patchline=$line") }
    open_target('com.epicgames.launcher://apps/' . join('%3A', split /:/, $epic{$id}) . '?action=launch&silent=true');
}
# The game being played, known by the folder its program runs from.
my %playing = (id => '');
sub running_game {
    games();
    my $found = '';
    if (%gameFolder) {
        my @paths = $mac ? split /\n/, run(3, 'ps', '-axo', 'comm=') || '' : grep { defined } map { readlink "$_/exe" } glob '/proc/[0-9]*';
        FIND: for my $id (sort keys %gameFolder) { for (@paths) { if (index($_, $gameFolder{$id}) == 0) { $found = $id; last FIND } } }
    }
    if (!$found) { $playing{id} = ''; return undef }
    %playing = (id => $found, since => now_ms()) if $playing{id} ne $found;
    my ($g) = grep { $_->{id} eq $found } @$games or return undef;
    +{ map({ ($_ => $g->{$_}) } qw(id store app name minutes)), since => $playing{since} };
}

# ---- What sounds, by pitch, for the visualizer: only while a page shows it ----
my ($earPid, $earOut, $earBuf, $earAsked, $earBad, $earProblem) = (0, undef, '', 0, 0);
sub ear_stop { return unless $earPid; close $earOut; kill 'TERM', $earPid; waitpid $earPid, 0; my $p = $earPid; @kids = grep { $_ != $p } @kids; $earPid = 0 }
sub levels {
    return undef unless $mac;
    if (!$_[0]) { ear_stop() if $earPid && time - $earAsked > 10; return $earProblem ? { out => [], mic => [], micMuted => undef, problem => $earProblem } : { out => [], mic => [], micMuted => undef } }
    $earAsked = time;
    if (!$earPid && time > $earBad) {
        # When it ends by itself, it is tried again now and then: the permission may have come.
        $earBad = time + 20; $earBuf = '';
        $earPid = open($earOut, '-|');
        if (defined $earPid && !$earPid) { $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP); open STDIN, '<', '/dev/null'; open STDERR, '>', '/dev/null'; exec 'osascript', '-l', 'JavaScript', '-e', part('mac'), 'ear' or POSIX::_exit(127) }
        if ($earPid) { $earOut->blocking(0); push @kids, $earPid }
    }
    my @bands;
    if ($earPid) {
        my $got; while ($got = sysread $earOut, $earBuf, 65536, length $earBuf) { }
        while ($earBuf =~ s/^([^\n]*)\n//) {
            my $r = eval { $reader->decode($1) } || {};
            push @bands, @{ $r->{bands} } if $r->{bands};
            if ($r->{problem}) { $earProblem = $r->{problem}; need('sound') if $earProblem eq 'access' } elsif ($r->{bands}) { $earProblem = undef }
        }
        ear_stop() if defined $got && !$got;
    }
    splice @bands, 0, @bands - 640 if @bands > 640;
    { out => [], mic => [], micMuted => undef, bands => \@bands, bandCount => 16, problem => $earProblem };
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
# What was asked aside for this one itself, not for the phone.
sub inner { my $j = shift; return 0 unless $j->{id} =~ /^(speed|players)$/; $j->{id} eq 'speed' ? speed_done($j->{result}) : mac_done($j->{id}, $j->{result}); 1 }
sub speed_state { $speed{asked} = time; { running => yes($speed{running}), problem => $speed{problem}, history => $speed{history} } }
sub speed_clock { speed_start() if !$speed{running} && time - $speed{asked} < 900 && time - $speed{last} >= 3600 }

# ---- What a button does ----
sub step {
    my $s = shift;
    my $t = $s->{type} || '';
    return open_app($s->{target}, $s->{name}) if $t eq 'app';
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
# Where Claude Code is. Started with the system, the PATH does not have the places its installers use.
my ($claudeIs, $claudeAsked) = ('', 0);
sub claude_path {
    return $claudeIs if $claudeIs && -x $claudeIs;
    delete $where{claude};
    ($claudeIs) = grep { $_ && -f $_ && -x _ } have('claude'), map({ "$home/$_/claude" } qw(.claude/local .npm-global/bin .volta/bin .bun/bin n/bin .asdf/shims .local/share/mise/shims .yarn/bin)), reverse(glob "\Q$home\E/.nvm/versions/node/*/bin/claude"), glob("\Q$home\E/.local/share/fnm/node-versions/*/installation/bin/claude");
    # Last, whoever knows it: the user's own shell.
    if (!$claudeIs && time - $claudeAsked > 600) { $claudeAsked = time; my $o = run(8, $ENV{SHELL} || '/bin/sh', '-lic', 'command -v claude') || ''; $claudeIs = $1 if $o =~ m{^(/\S.*)$}m && -x $1 }
    $claudeIs || '';
}
sub claude_usage {
    my $claude = claude_path() or return { problem => 'missing' };
    # An `npm` one starts with the node that is beside it.
    local $ENV{PATH} = dirname($claude) . ":$ENV{PATH}";
    delete local @ENV{qw(CLAUDECODE CLAUDE_CODE_ENTRYPOINT)};
    my ($a, $b, $c) = (run(30, $claude, '--version') || '') =~ /(\d+)\.(\d+)\.(\d+)/ or return { problem => 'failed' };
    # Older versions could take "/usage" for a question and spend tokens on it.
    return { problem => 'old' } if $a < 2 || $a == 2 && ($b < 1 || $b == 1 && $c < 273);
    # No hooks, so this run is not one more session.
    my $f = File::Temp->new(SUFFIX => '.json'); print $f '{"disableAllHooks":true}'; close $f;
    my $o = run(110, $claude, '-p', '/usage', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config', '--settings', "$f");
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

# ---- Claude Code from the panel: crew.pl, in a copy of this process, so nothing waits for it ----
my ($crewPid, $crewIn, $crewOut, $crewSent) = (0, undef, undef, '');
sub crew_run { my ($in, $out) = @_; my $code = part('crew'); defined $code && eval "$code" or die $@ || "crew\n"; Crew::main_loop($in, $out) }
sub crew_stop { return unless $crewPid; close $crewIn; close $crewOut; kill 'TERM', $crewPid; waitpid $crewPid, 0; my $p = $crewPid; @kids = grep { $_ != $p } @kids; $crewPid = 0 }
sub crew_ask {
    my ($line, $secs) = @_;
    if (!$crewPid) {
        pipe(my $r, $crewIn) && pipe($crewOut, my $w) or return undef;
        my $pid = fork;
        return undef unless defined $pid;
        if (!$pid) { close $crewIn; close $crewOut; @kids = (); $macPid = $earPid = 0; eval { crew_run($r, $w) }; POSIX::_exit(1) }
        close $r; close $w;
        $crewPid = $pid; push @kids, $pid;
        $crewIn->autoflush(1); $crewOut->blocking(0);
    }
    $line = bytes($line); $line =~ s/\n/ /g;
    print $crewIn "$line\n";
    my $a = line_from($crewOut, $secs);
    crew_stop() unless defined $a;
    $a;
}

# ---- One order, from the phone or from the installed Phone Deck ----
my %taskIcons;
sub task_icon {
    my $f = shift or return '';
    if (!$taskIcons{$f}) { my $png = icon($f, 64); $taskIcons{$f} = { name => $png ? substr(sha1_hex($png), 0, 12) : '', data => $png ? encode_base64($png, '') : undef } }
    $taskIcons{$f}{name};
}
my $settingsUrl = '';
# "Remember this computer" on the phone: a small starter that begins with this user's session and waits to be asked for.
sub remember {
    my $o = shift;
    return 0 unless $byCommand && ($o->{id} || '') =~ /^[0-9a-f]{12}$/ && ($o->{key} || '') =~ /^[0-9a-f]{48}$/ && $o->{text};
    my $dir = ($mac ? "$home/Library/Application Support/Phone Deck" : ($ENV{XDG_DATA_HOME} || "$home/.local/share") . '/phone-deck') . "/$o->{id}";
    my $label = "app.phonedeck.wait-$o->{id}";
    my $link = $mac ? "$home/Library/LaunchAgents/$label.plist" : ($ENV{XDG_CONFIG_HOME} || "$home/.config") . "/autostart/phone-deck-$o->{id}.desktop";
    # What goes into those files is quoted for a shell, a .desktop and XML at once by not having any of their marks.
    return 0 if $dir =~ /["\\`\$%&<>\n]/;
    my $old = umask 077;
    my $put = sub { my ($f, $d, $mode) = @_; open(my $h, '>:raw', $f) or return 0; print $h bytes($d); close $h or return 0; chmod $mode, $f if $mode; 1 };
    my $ok = eval {
        make_path($dir, dirname($link));
        $put->("$dir/wait.pl", $o->{text}) && $put->("$dir/phone.json", $json->encode({ host => $link{host}, port => $link{port}, pin => $link{pin}, key => $o->{key}, link => text($link), seen => int time }))
            && $put->($link, $mac ? qq(<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n<key>Label</key><string>$label</string>\n<key>ProgramArguments</key><array><string>/usr/bin/perl</string><string>$dir/wait.pl</string></array>\n<key>RunAtLoad</key><true/>\n<key>LimitLoadToSessionType</key><string>Aqua</string>\n</dict></plist>\n)
                : qq([Desktop Entry]\nType=Application\nName=Phone Deck\nExec=perl "$dir/wait.pl"\nNoDisplay=true\nX-GNOME-Autostart-enabled=true\n));
    };
    # The connection opens in a Terminal window, which already has the permissions it was given.
    $ok &&= $put->("$dir/Phone Deck.command", qq(#!/bin/sh\nexec /usr/bin/perl "$dir/wait.pl" --connect\n), 0700) if $mac;
    umask $old;
    return 0 unless $ok;
    if ($mac && !$ENV{PHONEDECK_HOME}) { works(8, 'launchctl', 'bootstrap', "gui/$<", $link) or works(8, 'launchctl', 'kickstart', "gui/$</$label") ; return 1 }
    # On its own from now on: closing this window does not end it.
    my $pid = fork;
    return 0 unless defined $pid;
    if (!$pid) {
        POSIX::setsid();
        $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP ALRM);
        if (my $again = fork) { POSIX::_exit(0) }
        open STDIN, '<', '/dev/null'; open STDOUT, '>', '/dev/null'; open STDERR, '>', '/dev/null';
        POSIX::close($_) for 3 .. 30;
        exec { $^X } $^X, "$dir/wait.pl" or POSIX::_exit(127);
    }
    waitpid $pid, 0;
    1;
}
my %orders = (
    remember => sub { { ok => yes(remember($_[0])) } },
    media => sub { { ok => yes(media_act($_[0]{action}, $_[0]{at}, $_[0]{mode})) } },
    audio => sub { my $o = shift; { ok => yes($o->{output} ? set_output($o->{output}) : $o->{input} ? set_device('input', $o->{input}) : $o->{settings} ? sound_settings() : set_volume($o->{target}, $o->{volume}, $o->{muted})) } },
    system => sub { { ok => yes(system_act($_[0]{action})) } },
    open => sub { { ok => yes(($_[0]{target} || '') =~ m{^https://} && open_target($_[0]{target})) } },
    'call-join' => sub {
        return { ok => yes(0) } unless ($_[0]{target} || '') =~ m{^https://};
        my $m = media(); media_act('toggle') if $m && $m->{playing};
        { ok => yes(open_target($_[0]{target})) };
    },
    call => sub { { ok => yes(0), result => 'no-call' } },
    settings => sub { my $at = ($_[0]{section} || '') =~ /^([a-zA-Z]{1,20})$/ ? "#$1" : ''; { ok => yes($settingsUrl && open_target($settingsUrl . $at)) } },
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
    windows => sub { my $l = windows(); { problem => $windowsProblem, noPictures => yes($noPictures), list => $l ? [map { my %w = %$_; $w{icon} = task_icon(delete $w{file}) if $mac; delete @w{qw(file x y w h)}; \%w } @$l] : undef } },
    allow => sub { { ok => yes(open_privacy($_[0]{what})) } },
    window => sub { { ok => yes(window_act($_[0]{id}, $_[0]{action})) } },
    thumb => sub { my $d = thumb($_[0]{id}, $_[0]{width}); { data => $d ? encode_base64($d, '') : undef } },
    tabs => sub { my $r = tabs($_[0]{id}); { list => $r ? $r->{list} : undef } },
    tab => sub { my $r = tabs(@{ $_[0] }{qw(id action i name)}); { ok => yes($r && $r->{ok}) } },
    games => sub { { list => games() } },
    'game-cover' => sub { my $d = game_cover($_[0]{id}); { data => $d ? encode_base64($d, '') : undef } },
    'game-launch' => sub { { ok => yes(game_launch($_[0]{id})) } },
    crew => sub { my $r = crew_ask($_[0]{json}, 18); defined $r ? { out => $r } : { ok => yes(0) } },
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
    steps => sub { my $i = 0; for (@{ $_[0]{steps} || [] }) { $i++; $why = undef; return { ok => yes(0), step => $i, why => $why } unless eval { step($_) } } { ok => yes(1), step => $i } },
    'profile-steps' => sub { my ($i, @n) = (0); for (@{ $_[0]{steps} || [] }) { push @n, $i unless eval { step($_) } || $_->{type} eq 'close'; $i++ } { failed => \@n } },
    claude => \&claude_usage,
    codex => \&codex_usage,
);
# These may take a while and leave nothing behind here: they run beside the readings.
my %aside = map { ($_ => 1) } qw(claude codex steps profile-steps photos photo thumb tabs tab games game-cover);

my ($round, $lastGame) = (0);

# ---- For the installed Phone Deck ----
sub serve {
    $| = 1;
    my %more = (
        'audio-read' => sub { audio() },
        # What went wrong is told, when it is known.
        press => sub { $why = undef; my $ok = press($_[0]{keys}); { ok => yes($ok), why => $why } },
        launch => sub { $why = undef; my $ok = open_app($_[0]{target}); { ok => yes($ok), why => $why } },
        'open-apps' => sub { { list => [open_apps()] } },
        'close-app' => sub { yes(quit_app($_[0]{pid})) },
        'close-named' => sub { yes(quit_named($_[0]{name}) > 0) },
        'windows-all' => sub { my $l = windows(); { list => $l, problem => $windowsProblem, noPictures => yes($noPictures) } },
        watch => sub { watch($_[0]{net}, $_[0]{downloads}) },
        play => sub { { watch => watch($_[0]{net}, $_[0]{downloads}), game => $round++ % 5 ? $lastGame : ($lastGame = running_game()), levels => levels($_[0]{levels}) } },
        'media-read' => sub { media() },
        cover => sub { $cover },
    );
    while (defined(my $line = <STDIN>)) {
        my $o = eval { $reader->decode($line) };
        inner($_) for finished();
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

my $lastBattery;
my ($lastGpu, $lastDisks, $lastAudio, $lastMedia, $lastMediaAt) = (undef, []);
my %needs = (net => 0, downloads => 0);
sub snapshot {
    $round++;
    my @c = $mac ? () : linux_cores();
    $cores = @c if @c;
    procs() if $mac || $round % 3 == 1;
    $lastGpu = gpu() if $round % 2 == 1;
    $lastDisks = disks() if $round % 30 == 1;
    $lastBattery = battery() if $round % 30 == 1;
    # On a Mac each of these starts a program that takes a moment.
    $lastAudio = audio() if !$mac || $round % 2 == 1;
    if (!$mac || $round % 2 == 0) { $lastMedia = media(); $lastMediaAt = now_ms() }
    $lastGame = running_game() if $round % 5 == 1;
    my $pct = $macCpu || 0;
    if (@c) { $pct = 0; $pct += $_ for @c; $pct /= @c }
    my $t = now_ms();
    my $m = $lastMedia ? { %$lastMedia } : undef;
    $m->{at} = least($m->{length}, $m->{at} + $t - $lastMediaAt) if $m && $m->{playing} && $m->{length};
    { t => $t, host => $hostName, os => $osName, uptime => uptime(), cpu => { name => $cpuName, pct => $pct, cores => [map { int($_ + .5) } @c], temp => cpu_temp() }, mem => mem(), battery => $lastBattery,
      gpu => $lastGpu, disks => $lastDisks, net => net(), ping => undef, procs => [@allProcs > 6 ? @allProcs[0 .. 5] : @allProcs], media => $m, weather => undef, audio => $lastAudio, obs => undef,
      game => $lastGame, discord => undef, call => undef, levels => levels($needs{levels}), fps => undef, watch => watch($needs{net}, $needs{downloads}), helperProblem => undef };
}

# The network cards in use, so the phone can wake this computer when it sleeps.
sub cards {
    my @found;
    if ($mac) {
        for (split /^(?=\S)/m, `ifconfig 2>/dev/null`) { push @found, $1 if /^en\d+:/ && /^\s*inet \d/m && /^\s*ether ([0-9a-f:]{17})/m }
    } else {
        for my $d (glob '/sys/class/net/*') { next unless -e "$d/device" && (slurp("$d/operstate") || '') =~ /^up/; push @found, $1 if (slurp("$d/address") || '') =~ /^([0-9a-f:]{17})/ }
    }
    s/://g for @found;
    [@found > 4 ? @found[0 .. 3] : @found];
}

sub connect_phone {
    ($hostName, $osName, $cpuName) = (host_name(), os_name(), cpu_name());
    my $user = getpwuid($<) || '';
    my ($code) = post('/pc/hello', { wake => cards(), host => $hostName, os => $osName, user => text($user), system => $mac ? 'mac' : 'linux' }, 8);
    if ($code != 200) { print "\n  $say{lost}\n"; exit 1 }
    bridge();
    $| = 1;
    print "\n  $say{connected}\n  $say{settings} $settingsUrl\n  $say{close}\n\n";
    linux_cores() unless $mac;
    # The hooks of another day, still in Claude Code's settings.
    crew_ask('{"act":"resume"}', 10) if index(slurp(($ENV{CLAUDE_CONFIG_DIR} || "$home/.claude") . '/settings.json') || '', 'phonedeck-hook.txt') >= 0;
    sleep .3;
    my ($failed, $sentCover, @results) = (0, '');
    while (1) {
        for (finished()) { next if inner($_); need('access') if (ref $_->{result} ? $_->{result}{why} || '' : '') eq 'access'; push @results, $_ }
        speed_clock();
        my $began = time;
        my $busy = 0;
        my $body = { snapshot => snapshot(), results => [@results] };
        $body->{cover} = $cover if $cover && $cover->{name} ne $sentCover;
        my $crew = $crewPid ? crew_ask('state', 5) : undef;
        $body->{crew} = $crew if defined $crew && $crew ne $crewSent;
        my ($code, $text) = post('/pc/sync', $body, 8);
        my $a = $code == 200 ? eval { answer_of($text) } : undef;
        if ($a) {
            $failed = 0; @results = ();
            $sentCover = $body->{cover}{name} if $body->{cover};
            $crewSent = $crew if defined $crew;
            %needs = %{ $a->{watch} || {} };
            for my $c (@{ $a->{commands} || [] }) {
                if ($c->{type} eq 'bye') { print "  $say{bye}\n"; exit 0 }
                next unless $c->{type} eq 'order';
                my $o = $c->{order};
                my $do = $orders{ $o->{do} || '' } || sub { { ok => yes(0) } };
                # One key or one change of volume is quicker done here.
                my $steps = $o->{do} eq 'steps' ? $o->{steps} || [] : [];
                if ($aside{ $o->{do} || '' } && !(@$steps == 1 && ($steps->[0]{type} || '') =~ /^(keys|media|audio)$/)) { job($c->{id}, sub { $do->($o) }); next }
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
if (@ARGV && $ARGV[0] eq '--serve') { serve() } elsif (@ARGV && $ARGV[0] eq '--crew') { crew_run(\*STDIN, \*STDOUT) } else { connect_phone() }
