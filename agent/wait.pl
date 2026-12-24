# Phone Deck: waits until this computer is asked for from the phone that remembers it. Then it opens the same connection
# the command opens. It only calls that phone, known by its certificate, and opens no port here.
# To take it away: delete the computer in the app, or delete this folder and what starts it (the "link" in phone.json).
use strict;
use warnings;
use Fcntl qw(:flock);
use File::Basename qw(dirname);
use IO::Select;
use IO::Socket::INET;
use IPC::Open2;
use Socket;
use JSON::PP ();
use Time::HiRes qw(time sleep);

my $here = dirname(__FILE__);
my $file = "$here/phone.json";
my $mac = $^O eq 'darwin';
my $json = JSON::PP->new->utf8->canonical;
sub phone { my $p = eval { open my $f, '<', $file or die; local $/; $json->decode(<$f>) }; $p }
sub keep { my $p = shift; my $old = umask 077; if (open my $f, '>', "$file.new") { print $f $json->encode($p); close $f; rename "$file.new", $file } umask $old }

# curl gets the key through its input, so it never shows in the list of processes.
sub post {
    my ($p, $path, $limit) = @_;
    my $pid = open2(my $out, my $in, 'curl', '-qsK', '-');
    print $in map { "$_\n" } qq(url = "https://$p->{host}:$p->{port}$path"), 'insecure', qq(pinnedpubkey = "sha256//$p->{pin}"), 'noproxy = "*"', 'connect-timeout = 2',
        "max-time = $limit", 'data = "{}"', 'header = "Content-Type: application/json"', qq(header = "X-DeskPilot-Key: $p->{key}"), 'write-out = "\n%{http_code}"';
    close $in;
    my $text = do { local $/; <$out> };
    waitpid $pid, 0;
    $text = '' unless defined $text;
    $text =~ s/\n(\d+)\z// ? ($1 + 0, $text) : (0, '');
}

# The phone may have another address now. Whoever answers still has to show its certificate.
sub ask {
    my $p = shift;
    my $who = substr $p->{pin}, 0, 16;
    my $s = IO::Socket::INET->new(Proto => 'udp', Broadcast => 1) or return '';
    $s->send("phonedeck? $who", 0, pack_sockaddr_in($p->{port} + 2, INADDR_BROADCAST)) or return '';
    my $sel = IO::Select->new($s);
    my $until = time + 1;
    while ((my $left = $until - time) > 0) {
        next unless $sel->can_read($left);
        my $from = $s->recv(my $said, 100) or last;
        return inet_ntoa((unpack_sockaddr_in($from))[1]) if $said eq "phonedeck! $who";
    }
    '';
}

my $p = phone() or exit;
if (@ARGV && $ARGV[0] eq '--connect') {
    my ($code, $script) = post($p, '/pc/script', 15);
    exit 1 unless $code == 200 && $script;
    open my $sh, '|-', 'sh' or exit 1;
    print $sh $script;
    close $sh;
    exit;
}

sub remove_self {
    my $p = shift;
    my $name = ($p->{link} || '') =~ m{([^/]+)\.plist$} ? $1 : '';
    unlink grep { $_ } $p->{link}, "$here/Phone Deck.command", $file, "$here/lock", __FILE__;
    rmdir $here;
    # Last: this ends it.
    system 'launchctl', 'bootout', "gui/$</$name" if $mac && $name && !$ENV{PHONEDECK_HOME};
    exit;
}

# One at a time, however it was started.
open my $lock, '>', "$here/lock" or exit;
flock $lock, LOCK_EX | LOCK_NB or exit;
my $missed = 0;
while (1) {
    # Written again when the computer is remembered again.
    $p = phone() or exit;
    my ($code, $text) = post($p, '/pc/wait', 40);
    if ($code == 200) {
        $missed = 0;
        if (time - ($p->{seen} || 0) > 86400) { $p->{seen} = int time; keep($p) }
        if ((eval { $json->decode($text)->{do} } || '') eq 'go') {
            # On a Mac it opens in Terminal, which already has the permissions given the first time.
            if ($mac && -e "$here/Phone Deck.command") { system 'open', '-g', '-a', 'Terminal', "$here/Phone Deck.command"; sleep 20 }
            else { system $^X, __FILE__, '--connect' }
        }
        sleep .3;
        next;
    }
    if ($code == 401) {
        # That phone does not remember this computer any more.
        my $now = phone() or exit;
        remove_self($now) if $now->{key} eq $p->{key};
        next;
    }
    # Three months without the phone: it is not coming back.
    remove_self($p) if time - ($p->{seen} || 0) > 90 * 86400;
    if ($missed++ % 5 == 0) {
        my $new = eval { ask($p) };
        if ($new && $new ne $p->{host}) { $p->{host} = $new; keep($p); next }
    }
    sleep 4;
}
