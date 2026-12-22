# Claude Code, used from the panel on Mac and Linux: what crew.cs does on Windows, with the same orders and answers.
# unix.pl loads it into a process of its own (`unix.pl --crew`, or a copy of itself when the PC is connected by
# command). One line of JSON in, one out; `state` gives everything that changes by itself. Nothing here waits for Claude.
package Crew;
use strict;
use warnings;
use Storable ();
use Cwd ();

{ no strict 'refs'; *{"Crew::$_"} = \&{"main::$_"} for qw(run have text bytes yes now_ms slurp utc secret basename dirname claude_path) }

my (@tasks, $chat, @talk, %sessions, @outside, @closing);
my ($chatSid, $chatProblem, $hooked) = ('', '', 0);
my ($LONGEST, $MOST) = (40000, 3);
my $home = $ENV{HOME} || (getpwuid($<))[7] || '/';
my $claudeHome = $ENV{CLAUDE_CONFIG_DIR} || "$home/.claude";
my $n = 0;

# ---- Small tools ----
sub str { my ($m, $k) = @_; ref $m eq 'HASH' && defined $m->{$k} && !ref $m->{$k} ? "$m->{$k}" : '' }
sub sub_of { my ($m, $k) = @_; ref $m eq 'HASH' && ref $m->{$k} eq 'HASH' ? $m->{$k} : undef }
sub list { my ($m, $k) = @_; ref $m eq 'HASH' && ref $m->{$k} eq 'ARRAY' ? @{ $m->{$k} } : () }
sub is { my ($m, $k) = @_; ref $m eq 'HASH' && $m->{$k} ? 1 : 0 }
# What went in for the first time and what came out: what Claude read again from its cache would hide the rest.
sub spent { my $u = shift; my $t = 0; $t += $u->{$_} || 0 for qw(input_tokens cache_creation_input_tokens output_tokens); $t }
sub leaf { my $p = defined $_[0] ? $_[0] : ''; $p =~ s{/+$}{}; $p = $p =~ m{([^/]+)$} ? $1 : ''; length $p ? $p : 'Claude Code' }
sub short { my ($s, $max) = @_; length $s > $max ? substr($s, 0, $max) : $s }
sub trim { my $s = $_[0]; $s =~ s/^\s+|\s+$//g; $s }
sub fail { { ok => yes(0), error => $_[0], why => short(defined $_[1] ? $_[1] : '', 300) } }
sub good { { ok => yes(1) } }
sub new_id { unpack 'H*', secret(16) }
sub changed {
    my ($files, $tool, $input) = @_;
    return unless $tool =~ /^(Edit|Write|NotebookEdit|MultiEdit)$/;
    my $f = str($input, 'file_path') || str($input, 'notebook_path') or return;
    $f = leaf($f);
    push @$files, $f if @$files < 50 && !grep { $_ eq $f } @$files;
}

# ---- What the panel asks for ----
sub act {
    my ($a, $o) = @_;
    return say_it(str($o, 'text')) if $a eq 'chat';
    if ($a eq 'chat-new') { stop($chat) if $chat; ($chat, $chatSid, $chatProblem, @talk) = (undef, '', ''); return good() }
    return { list => projects() } if $a eq 'projects';
    return begin(str($o, 'path'), str($o, 'text')) if $a eq 'task';
    return more(str($o, 'id'), str($o, 'text')) if $a eq 'more';
    if ($a eq 'stop') { my $id = str($o, 'id'); my ($r) = $id eq 'chat' ? $chat : grep { $_->{id} eq $id } @tasks; return fail('gone') unless $r; stop($r); return good() }
    if ($a eq 'stop-all') { stop($_) for @tasks; return good() }
    return { ok => yes(answer(str($o, 'id'), str($o, 'answer'), sub_of($o, 'answers'), str($o, 'text'))) } if $a eq 'answer';
    return detail(str($o, 'id')) if $a eq 'detail';
    return history() if $a eq 'history';
    return hooks(is($o, 'on')) ? good() : fail('claude-settings') if $a eq 'hooks';
    if ($a eq 'resume') { listen_on(1) if hooks_on(); return good() }
    fail('unknown');
}

sub ask_view {
    my $a = shift;
    my %v = (map({ ($_ => $a->{$_}) } qw(id session project tool text since)), always => $a->{always} || '', cut => yes($a->{cut}));
    if (length $a->{file}) { $v{file} = $a->{file}; $v{old} = defined $a->{old} ? $a->{old} : ''; $v{new} = defined $a->{new} ? $a->{new} : '' }
    $v{questions} = $a->{questions} if $a->{questions};
    $v{plan} = $a->{plan} if defined $a->{plan};
    \%v;
}
sub state_now {
    my (@ask, @list);
    for my $t (@tasks) {
        push @ask, map { ask_view($_) } @{ $t->{asks} };
        push @list, { id => $t->{id}, tool => 'claude', project => $t->{project}, state => $t->{state}, since => $t->{since}, own => yes(1) };
    }
    push @ask, map { ask_view($_) } @outside;
    for my $s (values %sessions) {
        # A window closed by force never says goodbye, so old news expires.
        if (now_ms() - $s->{since} > ($s->{state} eq 'done' ? 30 : 120) * 60000) { delete $sessions{$s->{id}}; next }
        push @list, { id => $s->{id}, tool => 'claude', project => $s->{project}, state => $s->{state}, since => $s->{since} };
    }
    my @said = @talk;
    my $busy = $chat && $chat->{state} eq 'working';
    push @said, { me => yes(0), text => $chat->{text} } if $busy && length $chat->{text};
    { sessions => \@list, permissions => \@ask, hooks => yes($hooked), chat => { busy => yes($busy), problem => $chatProblem, messages => \@said } };
}

# ---- Claude Code itself ----
my ($program, $programAt, $programProblem) = ('', 0, 'missing');
# '' when Claude Code is here and new enough: older ones do not know these options.
sub ready {
    return '' if $program && !$programProblem && -x $program && (stat _)[9] == $programAt;
    $program = claude_path() or return $programProblem = 'missing';
    $programAt = (stat $program)[9] || 0;
    my ($a, $b, $c) = (run(10, $program, '--version') || '') =~ /(\d+)\.(\d+)\.(\d+)/ or return $programProblem = 'failed';
    $programProblem = $a < 2 || $a == 2 && ($b < 1 || $b == 1 && $c < 273) ? 'old' : '';
}

my $folder;
sub temp_folder {
    return $folder if $folder && -d $folder;
    my $d = $^O eq 'darwin' ? ($ENV{TMPDIR} || '/tmp') . '/Phone Deck' : ($ENV{TMPDIR} || '/tmp') . "/phone-deck-$<";
    $d =~ s{/+}{/}g;
    mkdir $d, 0700;
    # Another user's folder with that name is not ours.
    $d = File::Temp::tempdir('phone-deck-XXXXXX', TMPDIR => 1) unless -d $d && !-l $d && (stat $d)[4] == $<;
    $folder = $d;
}
# Commands always ask, even the ones Claude Code takes for harmless.
sub rules {
    my $f = temp_folder() . '/claude-rules.json';
    open(my $h, '>', $f) or die "rules\n";
    print $h '{"permissions":{"ask":["Bash"]},"disableAllHooks":true}'; close $h;
    $f;
}
my $TALK = 'You are Claude, talking with someone through a small panel on their phone. Answer in their language, briefly and clearly, in plain text: no tables and no headings. You have no tools here and cannot see their files.';
my $WORK = 'The person follows this work from a phone. If the project has a CLAUDE.md, read it first. When a choice is really theirs, ask it with AskUserQuestion, in few and short options; otherwise decide yourself. They also allow or deny each action. If they deny one, do not try it another way: explain what is left. End with a short summary in their language, in plain text.';

sub new_run { my %r = (sid => '', state => 'working', text => '', problem => '', since => now_ms(), began => now_ms(), worked => 0, steps => [], files => [], spent => {}, asks => [], buf => '', @_); \%r }
sub set { my ($r, $s) = @_; if ($r->{state} ne $s) { $r->{state} = $s; $r->{since} = now_ms() } }
sub tokens { my $t = 0; $t += $_ for values %{ $_[0]{spent} }; $t }

sub start {
    my ($r, $prompt, $resume, $fork) = @_;
    # Its own settings only: a project or the user may have allowed things that here have to be asked.
    my @args = ('-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--strict-mcp-config', '--setting-sources=', '--settings', rules());
    push @args, $r->{chat} ? ('--include-partial-messages', '--tools=', '--system-prompt', $TALK)
        : ('--permission-mode', 'manual', '--permission-prompt-tool', 'stdio', '--tools', 'Read,Glob,Grep,Edit,Write,NotebookEdit,Bash,WebSearch,WebFetch,AskUserQuestion', '--append-system-prompt', $WORK);
    push @args, '--resume', $resume, $fork ? '--fork-session' : () if $resume;
    pipe(my $inR, my $inW) && pipe(my $outR, my $outW) or die "pipe\n";
    my $pid = fork;
    die "fork\n" unless defined $pid;
    if (!$pid) {
        # A group of its own, so it can be ended with everything it started.
        POSIX::setsid();
        $SIG{$_} = 'DEFAULT' for qw(PIPE INT TERM HUP);
        delete @ENV{qw(CLAUDECODE CLAUDE_CODE_ENTRYPOINT CLAUDE_CODE_SSE_PORT)};
        # An `npm` one starts with the node that is beside it.
        $ENV{PATH} = dirname($program) . ":$ENV{PATH}";
        chdir bytes($r->{cwd}) or POSIX::_exit(126);
        open STDIN, '<&', $inR; open STDOUT, '>&', $outW; open STDERR, '>', '/dev/null';
        exec { $program } $program, @args or POSIX::_exit(127);
    }
    close $inR; close $outW;
    $outR->blocking(0); $inW->autoflush(1); binmode $_ for $inW, $outR;
    @$r{qw(pid in out)} = ($pid, $inW, $outR);
    tell_it($r, { type => 'user', message => { role => 'user', content => $prompt } });
}
sub tell_it { my ($r, $m) = @_; my $h = $r->{in} or return; print $h $json->encode($m), "\n" }

# What came from Claude Code since last time; at its end, what it left.
sub follow {
    my $r = shift;
    my $got;
    while ($got = sysread $r->{out}, $r->{buf}, 65536, length $r->{buf}) { }
    my $over = defined $got && $got == 0;
    while ($r->{buf} =~ s/^([^\n]*)\n//) {
        my $m = eval { $reader->decode($1) };
        next unless ref $m eq 'HASH';
        if (hear($r, $m)) { close $r->{in} if $r->{in}; $r->{in} = undef; $r->{until} = time + 5 }
    }
    ended($r) if $over || $r->{until} && time > $r->{until};
}
sub ended {
    my $r = shift;
    return unless $r->{pid};
    # Whatever it left running goes too.
    kill 'KILL', -$r->{pid}; waitpid $r->{pid}, 0;
    close $r->{in} if $r->{in}; close $r->{out};
    @$r{qw(pid in out until)} = ();
    if (!$r->{answered}) { $r->{problem} = $r->{stopped} ? 'stopped' : 'failed'; finish($r) }
}
sub finish {
    my $r = shift;
    return if $r->{state} eq 'done';
    $r->{asks} = [];
    set($r, 'done');
    $r->{worked} += now_ms() - $r->{began};
    return if !$r->{chat} || !$chat || $chat != $r;
    note(0, $r->{text}) if $r->{text} =~ /\S/ && $r->{problem} ne 'login';
    $chatProblem = $r->{problem} eq 'stopped' ? '' : $r->{problem};
    $chatSid = $r->{sid} if $r->{sid};
}
sub note { push @talk, { me => yes($_[0]), text => short($_[1], 20000) }; shift @talk while @talk > 30 }
sub stop {
    my $r = shift;
    return if $r->{state} eq 'done' || !$r->{pid};
    $r->{stopped} = 1;
    kill 'KILL', -$r->{pid};
}

# One message from Claude Code. True when its turn is over.
sub hear {
    my ($r, $m) = @_;
    my $type = str($m, 'type');
    if ($type eq 'system') { $r->{sid} = str($m, 'session_id') if str($m, 'subtype') eq 'init'; return 0 }
    if ($type eq 'stream_event') {
        my $e = sub_of($m, 'event');
        my $d = sub_of($e, 'delta');
        $r->{text} .= str($d, 'text') if str($e, 'type') eq 'content_block_delta' && str($d, 'type') eq 'text_delta';
        return 0;
    }
    if ($type eq 'assistant') {
        my $msg = sub_of($m, 'message');
        my ($use, $id) = (sub_of($msg, 'usage'), str($msg, 'id'));
        if ($use && $id) { my $now = spent($use); $r->{spent}{$id} = $now if $now > ($r->{spent}{$id} || 0) }
        for my $p (list($msg, 'content')) {
            $r->{text} = str($p, 'text') if str($p, 'type') eq 'text' && str($p, 'text') =~ /\S/;
            next unless str($p, 'type') eq 'tool_use';
            push @{ $r->{steps} }, { id => str($p, 'id'), tool => str($p, 'name'), what => short(what(sub_of($p, 'input')), 200), state => 'working' };
            shift @{ $r->{steps} } if @{ $r->{steps} } > 60;
        }
        return 0;
    }
    if ($type eq 'user') {
        for my $p (list(sub_of($m, 'message'), 'content')) {
            next unless str($p, 'type') eq 'tool_result';
            for my $s (@{ $r->{steps} }) { $s->{state} = is($p, 'is_error') ? 'failed' : 'ok' if $s->{id} eq str($p, 'tool_use_id') && $s->{state} eq 'working' }
        }
        return 0;
    }
    if ($type eq 'control_request') {
        my ($q, $request) = (sub_of($m, 'request'), str($m, 'request_id'));
        if (str($q, 'subtype') ne 'can_use_tool') { tell_it($r, { type => 'control_response', response => { subtype => 'error', request_id => $request, error => 'not supported' } }); return 0 }
        my $input = sub_of($q, 'input') || {};
        my $a = describe(str($q, 'tool_name'), $input);
        @$a{qw(id request session project input)} = ('own-' . new_id(), $request, $r->{id}, $r->{project}, $input);
        if ($a->{tool} eq 'AskUserQuestion' && !consult($a, $input)) { decide($r, $a, 0, 'This question cannot be shown on a phone. Ask it in fewer words.'); return 0 }
        # Nobody should allow what cannot be seen whole, and here nobody else can answer.
        if ($a->{cut}) { decide($r, $a, 0, 'This is too long to be reviewed on a phone. Split it into smaller changes.'); return 0 }
        push @{ $r->{asks} }, $a;
        set($r, 'waiting');
        return 0;
    }
    if ($type eq 'control_cancel_request') {
        @{ $r->{asks} } = grep { $_->{request} ne str($m, 'request_id') } @{ $r->{asks} };
        set($r, 'working') if !@{ $r->{asks} } && $r->{state} eq 'waiting';
        return 0;
    }
    if ($type eq 'result') {
        my $text = str($m, 'result');
        $r->{problem} = $r->{stopped} ? 'stopped' : $text =~ /log ?in|authenticat|api key|OAuth/i ? 'login' : $text =~ /limit/i ? 'limit' : 'failed' if is($m, 'is_error') || str($m, 'subtype') ne 'success';
        $r->{text} = $text if $text =~ /\S/;
        $r->{answered} = 1;
        finish($r);
        return 1;
    }
    0;
}

# In few words: the file, the command or the words looked for.
sub what {
    my $input = shift;
    for (qw(file_path notebook_path)) { return leaf(str($input, $_)) if str($input, $_) ne '' }
    for (qw(command pattern query url path)) { return str($input, $_) if str($input, $_) ne '' }
    '';
}

my $plain = JSON::PP->new->canonical->allow_nonref;
# Everything Claude is asking for. Anything cut is said, because nobody should approve what they cannot see.
sub describe {
    my ($tool, $input) = @_;
    my %a = (tool => $tool, text => '', file => '', since => now_ms(), rules => []);
    if ($tool eq 'Edit' && exists $input->{old_string}) { @a{qw(file old new)} = map { str($input, $_) } qw(file_path old_string new_string); $a{text} = 'replace_all' if is($input, 'replace_all') }
    elsif ($tool eq 'Write') { @a{qw(file old new)} = (str($input, 'file_path'), '', str($input, 'content')); $a{text} = 'overwrite' if -e bytes($a{file}) }
    else {
        my @k = sort { ($b eq 'command') <=> ($a eq 'command') || $a cmp $b } grep { $_ ne 'description' } keys %$input;
        my $v = sub { my $x = $input->{$_[0]}; defined $x && !ref $x ? $x : $plain->encode($x) };
        $a{text} = join "\n", map { @k > 1 ? "$_: " . $v->($_) : $v->($_) } @k;
    }
    my $size = 0; $size += length for grep { defined } @a{qw(text old new)};
    if ($a{cut} = $size > $LONGEST) { for (qw(text old new)) { $a{$_} = short($a{$_}, 2000) if defined $a{$_} } }
    \%a;
}

# Claude's own questions and plans. False when one cannot be shown whole: then it is answered on the computer.
sub consult {
    my ($a, $input) = @_;
    @$a{qw(input text cut)} = ($input, '', 0);
    return 0 unless $input;
    if ($a->{tool} eq 'ExitPlanMode') { $a->{plan} = str($input, 'plan'); return $a->{plan} =~ /\S/ && length $a->{plan} <= 40000 }
    my @q = list($input, 'questions');
    return 0 if !@q || length $json->encode(\@q) > 40000;
    $a->{questions} = [];
    for my $q (@q) {
        return 0 if str($q, 'question') eq '';
        push @{ $a->{questions} }, { question => str($q, 'question'), header => str($q, 'header'), multi => yes(is($q, 'multiSelect')), options => [map { { label => str($_, 'label'), description => str($_, 'description') } } list($q, 'options')] };
    }
    1;
}
# One answer for each question, and nothing else.
sub fits {
    my ($a, $answers) = @_;
    return 1 unless $a->{questions};
    return 0 unless $answers;
    my %names = map { ($_->{question} => 1) } @{ $a->{questions} };
    for (keys %names) { return 0 if str($answers, $_) !~ /\S/ || length str($answers, $_) > 8000 }
    keys %$answers == keys %names;
}
# What Claude Code gets back when it is allowed: for its questions, with the answers in it.
sub filled { my $a = shift; $a->{questions} ? { %{ $a->{input} }, answers => $a->{answers} } : $a->{input} }
sub decide {
    my ($r, $a, $allow, $why) = @_;
    changed($r->{files}, $a->{tool}, $a->{input}) if $allow;
    tell_it($r, { type => 'control_response', response => { subtype => 'success', request_id => $a->{request}, response => $allow ? { behavior => 'allow', updatedInput => filled($a) } : { behavior => 'deny', message => $why } } });
}
sub answer {
    my ($id, $answer, $answers, $words) = @_;
    return 0 unless $answer =~ /^(allow|deny|always)$/;
    for my $r (@tasks) {
        my ($a) = grep { $_->{id} eq $id } @{ $r->{asks} } or next;
        return 0 if $answer eq 'always' || $answer eq 'allow' && !fits($a, $answers);
        $a->{answers} = $answers;
        @{ $r->{asks} } = grep { $_ != $a } @{ $r->{asks} };
        set($r, 'working') unless @{ $r->{asks} };
        decide($r, $a, $answer eq 'allow', 'The user denied this from their phone.');
        return 1;
    }
    my ($o) = grep { $_->{id} eq $id } @outside or return 0;
    return 0 if $answer ne 'deny' && $o->{cut} || $answer eq 'always' && !$o->{always} || $answer eq 'allow' && !fits($o, $answers);
    @$o{qw(answers words)} = ($answers, length $words > 8000 ? '' : trim($words));
    @outside = grep { $_ != $o } @outside;
    if (my $s = $sessions{$o->{session}}) { @$s{qw(state since)} = ('working', now_ms()) }
    settle($o, $answer);
    1;
}

# ---- The conversation ----
sub say_it {
    my $text = trim($_[0]);
    return fail('bad-text') if $text eq '' || length $text > 8000;
    my $problem = ready();
    if ($problem) { $chatProblem = $problem; return fail($problem) }
    return fail('busy') if $chat && ($chat->{state} ne 'done' || $chat->{pid});
    $chatProblem = '';
    note(1, $text);
    $chat = new_run(id => 'chat', chat => 1, cwd => temp_folder(), project => 'Phone Deck', prompt => $text);
    if (!eval { start($chat, $text, $chatSid, 0); 1 }) { set($chat, 'done'); $chatProblem = 'failed'; return fail('failed', $@) }
    good();
}

# ---- Tasks ----
# Not the whole user folder, a drive or the system's own places: a task reads its project without asking.
sub allowed {
    my $cwd = shift;
    return 0 unless defined $cwd && $cwd =~ m{^/} && -d bytes($cwd);
    my $full = Cwd::realpath(bytes($cwd)) || return 0;
    my $me = Cwd::realpath($home) || $home;
    return 0 if $full =~ m{^/[^/]*$} || $full eq $me || $full =~ m{^/(Users|home|Volumes|mnt|media)/[^/]+$} && $full !~ m{^/(Volumes|mnt|media)/};
    for my $bad ("$me/Library", "$me/.config", "$me/.ssh", $ENV{TMPDIR} || '/tmp', '/tmp', $claudeHome, qw(/System /Library /Applications /usr /bin /sbin /etc /private/etc /dev /proc /sys /boot /root)) {
        my $b = Cwd::realpath($bad) || $bad;
        return 0 if index("$full/", "$b/") == 0;
    }
    1;
}
my %heads;
# The folder a session was opened in, from the first lines of its file.
sub cwd_of {
    my $f = shift;
    return $heads{$f} if $heads{$f};
    open(my $h, '<:raw', $f) or return '';
    for (1 .. 30) {
        my $l = <$h>; last unless defined $l;
        if ($l =~ /"cwd":("(?:[^"\\]|\\.)*")/) { my $c = eval { $reader->decode($1) }; return $heads{$f} = $c if $c }
    }
    '';
}
# The folders where Claude Code was already used, the latest first.
sub projects {
    my %last;
    opendir(my $d, "$claudeHome/projects") or return [];
    for my $p (map { "$claudeHome/projects/$_" } grep { !/^\./ } readdir $d) {
        opendir(my $in, $p) or next;
        my ($newest, $at) = ('', 0);
        for (grep { /\.jsonl$/ } readdir $in) { my $t = (stat "$p/$_")[9] || 0; ($newest, $at) = ("$p/$_", $t) if $t > $at }
        next unless $newest;
        my $cwd = cwd_of($newest);
        next unless allowed($cwd);
        $cwd =~ s{/+$}{};
        $last{$cwd} = $at if $at > ($last{$cwd} || 0);
    }
    my @all = sort { $last{$b} <=> $last{$a} } keys %last;
    splice @all, 30 if @all > 30;
    [map { { path => $_, name => leaf($_), time => $last{$_} * 1000 } } @all];
}
sub working { scalar grep { $_->{state} ne 'done' } @tasks }
sub open_task {
    my ($cwd, $text, $resume, $fork) = @_;
    $text = trim($text);
    return fail('bad-text') if $text eq '' || length $text > 8000;
    my $problem = ready();
    return fail($problem) if $problem;
    return fail('too-many') if working() >= $MOST;
    my $r = new_run(id => 'task:' . new_id(), cwd => $cwd, project => leaf($cwd), prompt => $text);
    return fail('failed', $@) unless eval { start($r, $text, $resume, $fork); 1 };
    unshift @tasks, $r;
    my $i = 0;
    @tasks = grep { $i++ < 8 || $_->{state} ne 'done' || $_->{pid} } @tasks;
    { ok => yes(1), id => $r->{id} };
}
# Only from the list the panel was given, never any folder by its path.
sub begin { my ($path, $text) = @_; (grep { $_->{path} eq $path } @{ projects() }) ? open_task($path, $text, '', 0) : fail('bad-project') }
sub more {
    my ($id, $text) = @_;
    my ($i) = grep { $tasks[$_]{id} eq $id } 0 .. $#tasks;
    if (defined $i) {
        my $r = $tasks[$i];
        $text = trim($text);
        return fail('bad-text') if $text eq '' || length $text > 8000;
        my $problem = ready();
        return fail($problem) if $problem;
        return fail('busy') if $r->{state} ne 'done' || $r->{pid} || !$r->{sid};
        return fail('too-many') if working() >= $MOST;
        my $next = new_run(map({ ($_ => $r->{$_}) } qw(id cwd project sid worked)), prompt => $text, files => [@{ $r->{files} }], spent => { %{ $r->{spent} } });
        return fail('failed', $@) unless eval { start($next, $text, $r->{sid}, 0); 1 };
        $tasks[$i] = $next;
        return { ok => yes(1), id => $id };
    }
    # A session of the computer goes on in a copy, so its own window is left as it is.
    my $file = file_of($id) or return fail('gone');
    my $cwd = cwd_of($file);
    allowed($cwd) ? open_task($cwd, $text, basename($file, '.jsonl'), 1) : fail('bad-project');
}

# ---- What was done: read from Claude Code's own session files, without spending anything ----
# One file only grows, so each reading goes on where the last one ended. It is done in a process aside.
my (%logs, $gather, $gathered, $history);
sub read_log {
    my ($f, $l) = @_;
    $l ||= { offset => 0, worked => 0, tokens => 0, last => 0, cwd => '', text => '', seen => {}, days => {}, files => [] };
    my $size = -s $f || 0;
    return read_log($f) if $size < $l->{offset};
    return $l if $size == $l->{offset};
    open(my $h, '<:raw', $f) or return $l;
    seek $h, $l->{offset}, 0;
    my @texts;
    while (defined(my $s = <$h>)) {
        # A line still being written stays for the next reading.
        last unless $s =~ /\n\z/;
        $l->{offset} += length $s;
        if ($l->{cwd} eq '' && $s =~ /"cwd":("(?:[^"\\]|\\.)*")/) { $l->{cwd} = eval { $reader->decode($1) } || '' }
        my $said = index($s, '"type":"assistant"') >= 0;
        next unless $said || index($s, '"type":"user"') >= 0;
        my $t = rindex $s, '"timestamp":"';
        next if $t < 0 || substr($s, $t + 13, 24) !~ /^(\d+)-(\d+)-(\d+)T(\d+):(\d+):(\d+)(?:\.(\d{1,3}))?/;
        my $ms = utc($1, $2, $3, $4, $5, $6) * 1000 + ($7 || 0);
        # The time between an answer and the next question is the person's, not Claude's.
        my $asks = !$said && index($s, '"tool_result"') < 0;
        $l->{worked} += $ms - $l->{last} if $l->{last} && !$asks && $ms > $l->{last} && $ms - $l->{last} < 600000;
        $l->{last} = $ms if $ms > $l->{last};
        next unless $said;
        # Quotes inside a text are always escaped, so these are the real fields; reading the whole line as JSON is slow here.
        if ($s =~ /"id":"(msg_[^"]+)"/) {
            my $id = $1;
            my $u = index $s, '"usage":{';
            if ($u >= 0) {
                my $use = substr $s, $u;
                my $now = 0; for my $k (qw(input_tokens cache_creation_input_tokens output_tokens)) { $now += $1 if $use =~ /"$k":(\d+)/ }
                my $was = $l->{seen}{$id} || 0;
                if ($now > $was) {
                    # The same message is written once for each of its parts, with the count repeated.
                    $l->{days}{POSIX::strftime('%Y-%m-%d', localtime($ms / 1000))} += $now - $was;
                    $l->{tokens} += $now - $was; $l->{seen}{$id} = $now;
                }
            }
        }
        next if index($s, '"isSidechain":true') >= 0;
        push @texts, $s if index($s, '"type":"text"') >= 0; shift @texts if @texts > 5;
        if ($s =~ /"name":"(?:Edit|Write|NotebookEdit|MultiEdit)"/) { my $row = eval { $reader->decode($s) }; changed($l->{files}, str($_, 'name'), sub_of($_, 'input')) for grep { str($_, 'type') eq 'tool_use' } list(sub_of($row, 'message'), 'content') }
    }
    for my $s (@texts) { my $row = eval { $reader->decode($s) }; for (list(sub_of($row, 'message'), 'content')) { $l->{text} = str($_, 'text') if str($_, 'type') eq 'text' && str($_, 'text') =~ /\S/ } }
    $l;
}
sub aside {
    my @files = @_;
    pipe(my $r, my $w) or return undef;
    my $pid = fork;
    return undef unless defined $pid;
    if (!$pid) {
        close $r; $SIG{$_} = 'DEFAULT' for qw(INT TERM HUP);
        eval { POSIX::nice(10) };
        binmode $w;
        my %out; for (@files) { my $l = eval { read_log($_, $logs{$_}) }; $out{$_} = $l if $l }
        print $w Storable::freeze(\%out); close $w; POSIX::_exit(0);
    }
    close $w; binmode $r; $r->blocking(0);
    { pid => $pid, from => $r, got => '' };
}
# True when it ended; then what it read is kept.
sub collect {
    my ($j, $secs) = @_;
    my $until = time + $secs;
    while (1) {
        my $got; while ($got = sysread $j->{from}, $j->{got}, 1 << 20, length $j->{got}) { }
        if (defined $got) { waitpid $j->{pid}, 0; my $new = eval { Storable::thaw($j->{got}) }; %logs = (%logs, %$new) if $new; return 1 }
        my $left = $until - time;
        return 0 if $left <= 0;
        my $bits = ''; vec($bits, fileno $j->{from}, 1) = 1; select $bits, undef, undef, $left;
    }
}
sub session_files {
    my @all; my @dirs = ("$claudeHome/projects");
    while (defined(my $d = shift @dirs)) {
        opendir(my $h, $d) or next;
        for (grep { !/^\./ } readdir $h) { my $p = "$d/$_"; if (/\.jsonl$/) { push @all, $p } elsif (-d $p && !-l $p) { push @dirs, $p } }
    }
    @all;
}
# Tokens by day and project of the last 30 days. The first reading can take a while.
sub history {
    if ($gather && collect($gather, 0)) { $history = tally(@{ $gather->{files} }); ($gather, $gathered) = (undef, time) }
    if (!$gather && (!$history || time - $gathered > 60)) {
        my @f = grep { ((stat $_)[9] || 0) > time - 30 * 86400 } session_files();
        if ($gather = aside(@f)) { $gather->{files} = \@f; if (collect($gather, .5)) { $history = tally(@f); ($gather, $gathered) = (undef, time) } }
    }
    $history || { busy => yes(1) };
}
sub tally {
    my $first = POSIX::strftime('%Y-%m-%d', localtime(time - 29 * 86400));
    my %sum;
    for my $l (grep { $_ } @logs{@_}) {
        my $project = leaf($l->{cwd});
        for (grep { $_ ge $first } keys %{ $l->{days} }) { my $row = $sum{"$_|$project"} ||= { day => $_, project => $project, tokens => 0 }; $row->{tokens} += $l->{days}{$_} }
    }
    { rows => [values %sum] };
}
sub file_of {
    my $sid = ($_[0] || '') =~ /^claude:([0-9a-fA-F-]{36})$/ ? $1 : return undef;
    my $s = $sessions{$_[0]};
    return bytes($s->{path}) if $s && $s->{path} && -f bytes($s->{path});
    opendir(my $h, "$claudeHome/projects") or return undef;
    for (readdir $h) { return "$claudeHome/projects/$_/$sid.jsonl" if -f "$claudeHome/projects/$_/$sid.jsonl" }
    undef;
}
my %reading;
sub detail {
    my $id = shift;
    if (my ($r) = grep { $_->{id} eq $id } @tasks) {
        return { id => $id, own => yes(1), project => $r->{project}, state => $r->{state}, text => short($r->{text}, 20000), problem => $r->{problem}, prompt => $r->{prompt},
            worked => $r->{worked} + ($r->{state} eq 'done' ? 0 : now_ms() - $r->{began}), tokens => tokens($r), files => $r->{files}, steps => $r->{steps} };
    }
    my $f = file_of($id) or return fail('gone');
    my $j = $reading{$id} ||= aside($f) or return fail('gone');
    # A long session can take seconds to read the first time.
    return { busy => yes(1) } unless collect($j, .7);
    delete $reading{$id};
    my $l = $logs{$f} or return fail('gone');
    { id => $id, own => yes(0), project => leaf($l->{cwd}), text => short($l->{text}, 20000), problem => '', prompt => '', worked => $l->{worked}, tokens => $l->{tokens}, files => $l->{files}, steps => [], more => yes(allowed($l->{cwd})) };
}

# ---- The computer's own sessions, for one connected by command (an installed Phone Deck has claude-hook.mjs) ----
my $MARK = 'phonedeck-hook.txt';
my @EVENTS = qw(UserPromptSubmit PermissionRequest PostToolUse Notification Stop SessionEnd);
my ($listener, $hookSecret, @conns) = (undef, '');
sub settings_file { my $f = "$claudeHome/settings.json"; -l $f ? Cwd::realpath($f) || $f : $f }
sub hook_file { "$claudeHome/$MARK" }
sub load_settings {
    my $t = slurp(settings_file());
    return ({}, '') unless defined $t;
    $t =~ s/^\xef\xbb\xbf//;
    my $m = $reader->decode($t);
    die "not an object\n" unless ref $m eq 'HASH';
    ($m, $t);
}
sub ours { index(str($_[0], 'command'), $MARK) >= 0 }
sub hooks_on {
    my ($s) = eval { load_settings() } or return 0;
    for my $e (values %{ sub_of($s, 'hooks') || {} }) { next unless ref $e eq 'ARRAY'; for my $g (@$e) { return 1 if grep { ours($_) } list($g, 'hooks') } }
    0;
}
# Adds or removes only Phone Deck's own entries. Keeps a copy of the file as it was.
sub hooks {
    my $on = shift;
    my ($settings, $was) = eval { load_settings() } or return 0;
    my %hooks = %{ sub_of($settings, 'hooks') || {} };
    for my $e (keys %hooks) {
        next unless ref $hooks{$e} eq 'ARRAY';
        my @kept;
        for my $g (@{ $hooks{$e} }) {
            my @l = list($g, 'hooks');
            if (!grep { ours($_) } @l) { push @kept, $g; next }
            @l = grep { !ours($_) } @l;
            push @kept, { %$g, hooks => \@l } if @l;
        }
        if (@kept) { $hooks{$e} = \@kept } else { delete $hooks{$e} }
    }
    if ($on) {
        # Without this window the file is not there, and nothing happens.
        my $file = hook_file() =~ s/(["\\\$`])/\\$1/gr;
        for my $e (@EVENTS) {
            my $hook = { type => 'command', command => "curl -q -s -K \"$file\" --data-binary \"\@-\"; exit 0" };
            # Only a permission waits for an answer; the rest must not slow Claude down.
            if ($e eq 'PermissionRequest') { $hook->{timeout} = 1810 } elsif ($e ne 'SessionEnd') { $hook->{async} = yes(1) }
            $hooks{$e} = [ref $hooks{$e} eq 'ARRAY' ? @{ $hooks{$e} } : (), { hooks => [$hook] }];
        }
    }
    if (%hooks) { $settings->{hooks} = \%hooks } else { delete $settings->{hooks} }
    # In the order the file already had.
    my (%place, $i); while ($was =~ /"((?:[^"\\]|\\.)*)"\s*:/g) { $place{$1} ||= ++$i }
    my $order = sub { no warnings 'once'; ($place{$JSON::PP::a} || 1e9) <=> ($place{$JSON::PP::b} || 1e9) || $JSON::PP::a cmp $JSON::PP::b };
    my $pretty = JSON::PP->new->utf8->indent->indent_length(2)->space_after->sort_by($order);
    my $f = settings_file();
    return 0 unless eval {
        File::Path::make_path(dirname($f));
        my $mode = -e $f ? (stat _)[2] & 07777 : 0600;
        my $put = sub { my ($to, $t) = @_; open(my $h, '>:raw', $to) or die "write\n"; chmod $mode, $to; print $h $t or die "write\n"; close $h or die "write\n" };
        $put->("$f.phonedeck-backup", $was) if length $was;
        $put->("$f.phonedeck-new", $pretty->encode($settings));
        rename "$f.phonedeck-new", $f or die "write\n";
        1;
    };
    listen_on($on);
    1;
}

sub listen_on {
    my $on = shift;
    $hooked = $on ? 1 : 0;
    if (!$on) {
        settle($_, '') for splice @outside;
        %sessions = ();
        close $listener if $listener; $listener = undef;
        unlink hook_file();
        return;
    }
    return if $listener;
    $listener = IO::Socket::INET->new(Listen => 32, LocalAddr => '127.0.0.1', LocalPort => 0) or return;
    $listener->blocking(0);
    $hookSecret = unpack 'H*', secret(24);
    unlink hook_file();
    my $mask = umask 077;
    if (open(my $h, '>', hook_file())) { print $h 'url = "http://127.0.0.1:' . $listener->sockport . "/hook\"\nheader = \"Authorization: Bearer $hookSecret\"\nheader = \"Content-Type: application/json\"\nheader = \"Expect:\"\nnoproxy = \"*\"\nmax-time = 1805\n"; close $h }
    umask $mask;
}
sub reply {
    my ($c, $code, $body) = @_;
    return if $c->{over}++;
    # Nothing to say is an empty answer: curl prints it, and Claude Code reads what is printed.
    my $s = $c->{sock};
    $s->blocking(1);
    print $s "HTTP/1.1 $code OK\r\nContent-Type: application/json\r\nContent-Length: " . length($body) . "\r\nConnection: close\r\n\r\n$body";
    close $s;
}
sub serve_hook {
    my $c = shift;
    my $got = sysread $c->{sock}, $c->{buf}, 65536, length $c->{buf};
    return unless defined $got || !$!{EAGAIN};
    if (!$got) {
        # Claude Code closes the connection when the question is answered on the computer.
        @outside = grep { !$c->{ask} || $_ != $c->{ask} } @outside;
        $c->{over} = 1; close $c->{sock};
        return;
    }
    return if $c->{ask};
    if ($c->{buf} !~ /\r\n\r\n/) { reply($c, 400, '') if length $c->{buf} > 16000; return }
    my ($head, $body) = split /\r\n\r\n/, $c->{buf}, 2;
    my $size = $head =~ /^content-length:\s*(\d+)\s*$/im ? $1 : 0;
    return reply($c, 401, '') if $head !~ m{^POST /hook } || "$head\r\n" !~ /\r\nAuthorization: Bearer \Q$hookSecret\E\r\n/ || !$size || $size > 20_000_000;
    return if length $body < $size;
    my $e = eval { $reader->decode($body) };
    my $held = ref $e eq 'HASH' ? event($e) : undef;
    if ($held) { $held->{conn} = $c; $c->{ask} = $held; $c->{since} = time } else { reply($c, 200, '') }
}

# Gives the answer to a session of the computer, which is waiting for it. Nothing: it asks there.
sub settle {
    my ($a, $answer) = @_;
    my $c = $a->{conn} or return;
    return reply($c, 200, '') if $answer eq '';
    my $own = $a->{tool} eq 'AskUserQuestion' || $a->{tool} eq 'ExitPlanMode';
    my %d = $answer eq 'deny' ? (behavior => 'deny', message => defined $a->{plan} && $a->{words} ? "The user wants changes to the plan: $a->{words}" : 'The user denied this from the Phone Deck panel.') : (behavior => 'allow');
    # These two need their input back, with the answers in it.
    $d{updatedInput} = filled($a) if $own && $answer ne 'deny';
    $d{updatedPermissions} = $a->{rules} if $answer eq 'always';
    reply($c, 200, $json->encode({ hookSpecificOutput => { hookEventName => 'PermissionRequest', decision => \%d } }));
}
# An event of a session. Gives back the question when it has to wait for the panel's answer.
sub event {
    my $e = shift;
    my $sid = str($e, 'session_id');
    return undef if $sid eq '' || length $sid > 100;
    my ($id, $name) = ("claude:$sid", str($e, 'hook_event_name'));
    my $s = $sessions{$id} || { id => $id, state => '', since => now_ms() };
    @$s{qw(project path)} = (leaf(str($e, 'cwd')), str($e, 'transcript_path'));
    my $set = sub { @$s{qw(state since)} = ($_[0], now_ms()) if $s->{state} ne $_[0]; $sessions{$id} = $s };
    # Any news from the session itself means its question was settled on the computer.
    my $settled = sub { my @mine = grep { $_->{session} eq $id } @outside; @outside = grep { $_->{session} ne $id } @outside; settle($_, '') for @mine };
    if ($name eq 'SessionEnd') { $settled->(); delete $sessions{$id} }
    elsif ($name eq 'Stop') { $settled->(); $set->('done') }
    elsif ($name eq 'Notification') { $set->('waiting') if str($e, 'notification_type') eq 'permission_prompt' }
    elsif ($name eq 'UserPromptSubmit') { $settled->(); $set->('working') }
    # A subagent can go on working while the main session waits.
    elsif ($name eq 'PostToolUse') { $set->('working') unless grep { $_->{session} eq $id } @outside }
    elsif ($name eq 'PermissionRequest') {
        $set->('waiting');
        my ($tool, $input) = (str($e, 'tool_name'), sub_of($e, 'tool_input'));
        my $a = describe($tool, $input || {});
        my $own = $tool eq 'AskUserQuestion' || $tool eq 'ExitPlanMode';
        return undef if $own && !consult($a, $input);
        @$a{qw(id session project words)} = (new_id(), $id, $s->{project}, '');
        my @words;
        for my $g (list($e, 'permission_suggestions')) {
            # Only "allow this from now on" rules: never a change of mode or of folders.
            next if $own || str($g, 'type') ne 'addRules' || str($g, 'behavior') ne 'allow' || !list($g, 'rules');
            push @{ $a->{rules} }, $g;
            push @words, map { str($_, 'ruleContent') eq '' ? str($_, 'toolName') : str($_, 'toolName') . '(' . str($_, 'ruleContent') . ')' } list($g, 'rules');
        }
        $a->{always} = $a->{cut} ? '' : join ', ', @words;
        push @outside, $a;
        return $a;
    }
    undef;
}

# The one who asked is gone: the hooks stay in Claude Code's settings and simply find nobody.
sub close_all {
    for (@tasks, $chat ? $chat : ()) { kill 'KILL', -$_->{pid} if $_->{pid} }
    unlink hook_file() if $listener;
}

# ---- One line in, one line out ----
sub main_loop {
    my ($in, $out) = @_;
    $out->autoflush(1);
    $SIG{$_} = sub { close_all(); POSIX::_exit(0) } for qw(INT TERM HUP);
    my $buf = '';
    while (1) {
        push @closing, $chat if $chat && $chat->{pid} && !grep { $_ == $chat } @closing;
        @closing = grep { $_->{pid} } @closing;
        my %seen; my @runs = grep { $_->{pid} && !$seen{$_}++ } @tasks, @closing;
        @conns = grep { !$_->{over} } @conns;
        my $bits = '';
        vec($bits, fileno $_, 1) = 1 for $in, map({ $_->{out} } @runs), map({ $_->{sock} } @conns), $listener ? $listener : ();
        select my $r = $bits, undef, undef, 1;
        follow($_) for @runs;
        if ($listener) { while (my $c = $listener->accept) { $c->blocking(0); binmode $c; push @conns, { sock => $c, buf => '', since => time } } }
        for my $c (@conns) {
            serve_hook($c);
            next if $c->{over} || time - $c->{since} < ($c->{ask} ? 1800 : 10);
            @outside = grep { !$c->{ask} || $_ != $c->{ask} } @outside;
            reply($c, 200, '');
        }
        @conns = grep { !$_->{over} } @conns;
        next unless vec $r, fileno $in, 1;
        if (!sysread $in, $buf, 65536, length $buf) { close_all(); POSIX::_exit(0) }
        while ($buf =~ s/^([^\n]*)\n//) {
            my $line = $1;
            my $a = $line eq '"state"' || $line eq 'state' ? eval { state_now() } : eval { my $o = $reader->decode($line); act(str($o, 'act'), $o) } || fail('failed', $@);
            print $out $json->encode($a), "\n";
        }
    }
}
1;
