// sound.js: the songs and effects of Rooftop Dash, as data for Kit.sound.define().
//
// The music is chip dance music in which the bass is the melody, for a night
// chase over the roofs: F# minor, 156 beats a minute, and faster with the run
// (the game sets the tempo to 172 at the top speed).
//
// - main: the run. The hook is a riff of the bass voices (five static,
//   dirty waves: clipped, hollow, folded, nasal, wide; the line switches
//   between them note by note), cut hard by the kick: kick and bass
//   share one channel, as on a Game Boy, and that channel is the song's lead.
//   Each bar is a call and a response inside one line: the bass states two
//   beats, a high voice or the pulse bass throws back a short answer (a
//   two-note reply, a ratchet, a zip), and the bass takes the line up again.
//   Above it the high channels mostly drive: claps, off-beat hats, off-beat
//   chips. The speed of the run brings in the chips (layer 1) and an echo of
//   the answers (layer 2). The high lead sings only in one section, as the
//   contrast.
// - lobby: the same hook over a half-time beat, so that its notes ring.
// - countin: three beats, the hook's first call, three blips for the count.
// - win, over: two bars each that quote the hook, in F# major and in F# minor.
//
// The hook (bar 1 of the run): the root struck hard with an octave blip, its
// octave clipped short in the folded voice, a hollow step down that bends in,
// and a held fifth below cut dead by the kick; then a high two-note answer. Each note has its own length,
// attack and inflection on purpose.
//
// The effects use the same voices and keep to F# minor where they have a
// pitch. docs/sound-and-feel.md tells the format, the level classes and the
// targets; scripts/measure-audio.mjs measures each of them.

(() => {
  /** Join bars of rows (16 rows each in this file) into one channel string. */
  function bars(...list) {
    return list.join(' | ');
  }

  /** Return `count` bars of silence (16 rows each), stopping a note that sounds. */
  function rest(count) {
    return bars('- . . . . . . . . . . . . . . .', ...Array(count - 1).fill('. . . . . . . . . . . . . . . .'));
  }

  /** Return a bar with each note in the instrument `name` (a note with no instrument of its own takes the channel's). */
  function inVoice(bar, name) {
    return bar.replace(/([A-G][#b]?\d)(?=[=^_*%,\s]|$)/g, `$1:${name}`);
  }

  /** `count` copies of one bar, as a list. */
  const repeat = (bar, count) => Array(count).fill(bar);

  /** Return a bar of the hook channel with the kicks on beats 2 and 4 taken out: a half-time beat, so that the notes before them ring on. */
  function halfTime(bar) {
    return bar.split(/\s+/).map((row, i) => (row === 'k' && (i === 4 || i === 12) ? '.' : row)).join(' ');
  }

  // Marks in the rows: =n a length in rows (=0.5 a clipped 32nd), ^n a bend in
  // from n semitones below (negative: above), _n a fall at the end, * vibrato
  // (it starts late), %n an accent or a ghost, @table a change of timbre or
  // pitch inside the note, A>B a slide. Bass voices: gr clipped (the
  // channel's own), ho hollow, pl folded, re nasal, wo wide, sw a swell (all
  // static waves but the swell).

  // ------------------------------------------------------------- the hook
  // Kicks on the four beats leave three 16ths after each kick: the bass calls
  // in the first two beats, a high voice answers in the third, the bass (or
  // the pulse bass) leads into the next bar in the fourth.
  // Chords: F#m9 | Dmaj7 | Bm9 | C#7 || F#m9 | Dmaj7 | G#m7b5 C#7 | F#m9
  const HOOK = [
    'k F#2@blip=1.5 . F#3:pl=0.5 k E3:ho^1 C#3=2 . k . . . k A2:pl=0.5 B2:ho%60 C#3>D3%60',
    'k D3=1 D3:re%45 A3:pl=0.5 k F#3:ho E3=1 - k . . . k . . .',
    'k B2 D3:pl=0.5 F#3:ho k A3:wo=3 . . k . . . k G#3:pl=0.5 F#3:ho E3_1',
    'k C#3=0.5 C#2:re C#3:pl k F3:ho G#3:pl B3:ho=0.5 k C#4:pl B3:ho G#3 k F3:re . E3>F#3%60',
    'k F#2@blip=1.5 F#2%40 F#3:pl=0.5 k E3:ho^1 C#3=2 . k . . . k C#3:pl=0.5 B2:ho%60 C#3>D3%60',
    'k D3=1 D3:re%45 A3:pl=0.5 k F#3:ho E3=1 - k . . . k . . .',
    'k G#2:wo=1.5 . B2:pl k D3:ho C#3=1.5 . k . . . k B2:re G#2:ho F2%70',
    'k F#3:wo* . . . . . - . . k C#3:pl=0.5 . E3:ho - E3>F#3%60',
  ];
  // The answers of the high voice, in the third beat (and a zip in bar 4);
  // in bar 8 two square notes bridge the wide voice to the folded one.
  const ANSWER = [
    '- . . . . . . . . C#6=0.5 E6_2=1.5 . . . . .',
    '. . . . . . . . . A5,C#6 B5=1 . . . . .',
    '. . . . . . . . . D6@rat=2 . . . . . .',
    '. . . . . . . . . . . . . . C#6,G#5,F5,C#5 .',
    '. . . . . . . . . C#6@rat=1.5 . E6=0.5 . . . .',
    '. . . . . . . . . A5^2=1 . F#5=0.5 . . . .',
    '. . . . . . . . . F5^2=1 . G#5=0.5 . . . .',
    '. . . . . . . . A4:sq=0.5 B4>C#5:sq . . C#6,F#6=1 . - .',
  ];
  // The pulse bass: a clipped octave a 16th after the call in bars 2, 3, 6
  // and 7, the run of bar 4, and the last beat of bars 2 and 6, where the
  // bass channel is silent.
  const PULSE = [
    '- . . . . . . . . . . . . . . .',
    '. . D4=0.5 . . . . . . . . . . D4=0.5 C#4 B3^-1',
    '. . B3=0.5 . . A4=2 . . . . . . . . . .',
    '. C#4=0.5 . . . F4 G#4 B4=0.5 . C#5=1 . . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . D4=0.5 . . . . . . . . . . E4=0.5 D4 G#3^1',
    '. . G#3=0.5 . . . C#4=1.5 . . . . . . . . .',
    '. F#4* . . . . - . . . . . . . . .',
  ];
  // The second pass of the hook: the answers move into the pulse bass (the
  // middle of the line), and the high voice answers with zips an octave up.
  const ANSWER2 = [
    '- . . . . . . . . . . . . . . .',
    '. . . . . . . . . F#6,A6 . . . . . .',
    '. . . . . . . . . . . A4:sq,G#4:sq - . . .',
    '. . . . . . . . . . . . . . C#6,G#5,F5,C#5 .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . E6,C#6=0.5 . . . . . .',
    '. . . . . . . . . . . . D4:sq=0.5 . . .',
    '. . . . . . . . A4:sq=0.5 B4>C#5:sq . . C#6,F#6=1 . - .',
  ];
  const PULSE2 = [
    '- . . . . . . . . C#5=0.5 E5_2=1.5 . . . . .',
    '. . D4=0.5 . . . . . . . . . . D4=0.5 C#4 B3^-1',
    '. . B3=0.5 . . A4=2 . . . D5@rat=2 . . . . . .',
    '. C#4=0.5 . . . F4 G#4 B4=0.5 . C#5=1 . . . . . .',
    '. . . . . . . . . C#5@rat=1.5 . E5=0.5 . . . .',
    '. . D4=0.5 . . . . . . . . . . E4=0.5 D4 G#3^1',
    '. . G#3=0.5 . . . C#4=1.5 . . F4^2=1 . G#4=0.5 . . . .',
    '. F#4* . . . . - . . . . . . . . .',
  ];

  // ------------------------------------------------------------ the run
  // The bass runs alone through the chords under a broken kick; the high
  // channels only drive. Chords: F#m | F#m | D | E || F#m | F#m | Bm | C#7
  const RUN = [
    'k F#2^1 A2:pl=0.5 C#3:ho E3 F#3:wo=1 k E3:pl=0.5 C#3 - k B2:ho C#3=0.5 A2:pl - F#2^2',
    'k F#3:wo=1.5 . k F#2 G#2:re A2:pl B2:ho k C#3=0.5 - k E3:ho^1 F#3:pl=0.5 A3:ho G#3_1',
    'k D3 D3%40 F#3:pl=0.5 A3:ho C#4:pl=0.5 k A3:wo=2 . . k D3:re=0.5 E3:ho F#3 - D3^2',
    'k E2^2%70 E3:pl=0.5 k G#2:ho B2 D3:pl=0.5 E3:ho k D3=0.5 B2:re k G#2:wo=2 . E3:pl F2>F#2%60',
    'k F#2^1 A2:pl=0.5 C#3:ho E3 F#3:wo=1 k G#3:pl=0.5 A3:ho - k C#4:pl=0.5 B3:ho A3 G#3:ho F#3^1',
    'k F#3:wo=1.5 . k E3:pl=0.5 C#3:ho A2 - k F#2 F#2%40 k A2:pl=0.5 B2:ho C#3 B2:re_1',
    'k B2^2 D3:pl=0.5 F#3:ho A3 B3:pl=0.5 k A3:wo=2 . . k F#3:ho=0.5 E3 D3:pl - C#3^1',
    'k C#3=0.5 F3:pl k G#3:ho B3:pl k C#4:pl k B3:ho k G#3 k F3:re k E3>F#3:ho%60',
  ];
  // Square bridges: one or two plain square notes in the gap where one bass
  // voice ends and another begins, carrying the line from one to the next.
  const RUN_BRIDGES = [
    '- . . . . . . . . E5:sq,D5:sq - . . . . .',
    '. . . . . . . . . . D5:sq=0.5 . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . B4:sq=0.5 . . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . E5:sq=0.5_1 -',
    '. . . . . . . . . . . . . . . .',
  ];
  // The pulse bass doubles the wide voice's notes of the run an octave up.
  const RUN_PULSE = [
    '- . . . . F#4=1 . . . . . . . . . .',
    '. F#4=1.5 . . . . . . . . . . . . . .',
    '. . . . . . . A4=2 . . . . . . . .',
    '. . . . . . . . . . . . G#3=2 . . .',
    '. . . . . F#4=1 . . . . . C#5=0.5 . . . .',
    '. F#4=1.5 . . . . . . . . . . . . . .',
    '. . . . . . . A4=2 . . . . . . . .',
    '- . . . . . . . . . . . . . . .',
  ];

  // ------------------------------------------- the song (the contrast)
  // The high lead sings over the hook's chords; the bass goes back to the
  // root and its octave under it. Chords: F#m9 | Dmaj7 | Bm9 | C#7sus4 C#7 ||
  // F#m9 | Dmaj7 | Bm7 E7 | Amaj7 C#7
  const SONG = [
    'A5=2 . G#5^1 . . A5=1.5 . C#6 . B5_1=1.5 . E5* . . - .',
    'F#5=1.5 . E5 . . F#5=0.5 . A5 . C#6* . . . . B5=0.5 A5,B5',
    'C#6=2 . B5 . . C#6=0.5 . E6^2 . D6=1.5 . A5* . . . G#5,A5',
    'B5=2 . A5 . . F#5=1.5 . F5 . G#5 . B5,C#6,B5,G#5 . F5_1 . -',
    'A5=2 . G#5^1 . . A5=1.5 . C#6 . E6=1.5 . D6=0.5 C#6* . . -',
    'B5=1.5 . A5 . . F#5=0.5 . A5 . E5=1.5 . F#5 . . G#5,A5 B5',
    'D6=2 . C#6 . . B5=1 . G#5^1 . B5 . D6* . . . C#6',
    '. . . . B5=1.5 . A5 . G#5=0.5 . F5 . G#5 . B5_2 -',
  ];
  const SONG_BASS = [
    'k F#2 . F#3:pl=0.5 k F#2 . . k F#2=1 . A2:pl=0.5 k F#2 E2>F#2%60 .',
    'k D3 . D2:re=0.5 k D3 . . k D3=1 . F#3:pl=0.5 k D3 C#3>D3%60 .',
    'k B2 . B3:ho=0.5 k B2 . . k B2=1 . D3:pl=0.5 k B2 A2>B2%60 .',
    'k C#3 . C#2:re=0.5 k C#3 . . k C#3=1 . F3:pl=0.5 k C#3 G#2:ho .',
    'k F#2 . F#3:pl=0.5 k F#2 . . k F#2=1 . A2:pl=0.5 k F#2 E2>F#2%60 .',
    'k D3 . D2:re=0.5 k D3 . . k D3=1 . F#3:pl=0.5 k D3 C#3>D3%60 .',
    'k B2 . B3:ho=0.5 k B2 . . k E2=1%70 . G#2:ho=0.5 k E2%70 D#2>E2%60 .',
    'k A2 . A3:ho=0.5 k A2 . . k C#3=1 . F3:pl=0.5 k C#3 G#2:ho C#3>F#2%60',
  ];

  // --------------------------------------------------------- the breakdown
  // Bass and kick alone: a swell after a kick on 1 and 3, then more kicks bar
  // by bar, a roll, a bar of silence and a run of 64ths into the hook.
  const BREAK = [
    'k . F#2:sw . . . F#2=1 F#3:pl=0.5 k . F#2:sw . . F#2%50 F#2 C#3:ho',
    'k . F#2:sw . . . F#2=1 E3:pl=0.5 k . F#2:sw . . F#2 E2>F#2%60 A2:ho',
    'k . D3:sw . . . D3=1 D2:re k . D3:sw . . D3%50 D3 A3:ho',
    'k . D3:sw . . . D3=1 C#3:pl=0.5 k . D3:sw D3 k D3 E3:pl=0.5 F#3:ho',
    'k B2 B2%40 B3:ho . B2 B2=0.5 . k B2 B2 F#3:ho k B2 A2>B2%60 B2',
    'k C#3 C#3%40 C#2:re k C#3 C#3=0.5 F3:pl k C#3 C#3%40 G#2:re k C#3 B2>C#3%60 C#3',
    'k C#3 k C#3:ho k C#3 k F3:pl k G#3:ho k C#3 k k k k',
    '- . . . . . . . . . . . C#3:pl,E3:pl,F#3:ho,A3:ho G#3:ho_1=1 . .',
  ];

  // ---------------------------------------------------- drive (layer 1)
  // Off-beat chips: a chord tone killed after 22 ms on each off-beat eighth,
  // and a fast arpeggio tick before the next bar.
  /** One bar of chips on `notes` (four chord tones, one on each off-beat eighth) and a tick of `chord` on the last 16th. */
  function chips(notes, chord) {
    const [a, b, c, d] = notes.split(' ');
    return `. . ${a}=4t . . . ${b}=4t . . . ${c}=4t . . . ${d}=4t ${chord}=0.5`;
  }
  const CHIPS_HOOK = [
    chips('C#6 A5 C#6 E6', 'F#5+m7'), chips('A5 F#5 A5 C#6', 'D5+maj7'), chips('D6 B5 D6 F#5', 'B4+m7'), chips('F5 G#5 B5 C#6', 'C#5+7'),
    chips('C#6 A5 C#6 E6', 'F#5+m7'), chips('A5 F#5 A5 C#6', 'D5+maj7'), chips('B5 G#5 D6 F5', 'C#5+7'), chips('C#6 A5 F#5 A5', 'F#5+m7'),
  ];
  const CHIPS_RUN = [
    chips('C#6 A5 C#6 E6', 'F#5+m7'), chips('A5 C#6 E6 C#6', 'F#5+m7'), chips('A5 F#5 A5 D6', 'D5+maj7'), chips('B5 G#5 E6 D6', 'E5+7'),
    chips('C#6 A5 C#6 E6', 'F#5+m7'), chips('A5 C#6 E6 C#6', 'F#5+m7'), chips('D6 B5 F#5 A5', 'B4+m7'), chips('F5 G#5 B5 F5', 'C#5+7'),
  ];

  // ------------------------------------------------------------- drums
  // Claps on 2 and 4, hats on the off-beat eighths with ghost notes between;
  // sixteenth hats with accents under the run. The kick is in the hook channel.
  const GROOVE = '. hh%35 hh . cl hh%35 hh . . hh%35 hh . cl hh%35 hh hh%50';
  const GROOVE_OPEN = '. hh%35 oh . cl hh%35 hh . . hh%35 oh . cl hh%35 hh hh%50';
  const DRIVE = 'hh%60 hh%35 oh hh%35 cl hh%35 hh hh%60 hh%35 hh%35 oh hh%35 cl hh%35 hh hh%60';
  const FILL = '. hh%35 hh . cl hh%35 hh . cl . cl cl%70 cl cl,cl%60 cl,cl cl,cl';
  const FILL_ZAP = '. hh%35 hh . cl hh%35 hh . zp . zp . cl zp cl,cl cl,zp';

  // The verse: the hook with no high answers; only the square bridges join
  // its bass voices, and the pulse bass answers in the middle in bars 5-8.
  const VERSE_TOP = [
    '- . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . A4:sq,G#4:sq - . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . . . . . D4:sq=0.5 . . .',
    '. . . . . . . . A4:sq=0.5 B4>C#5:sq . . - . . .',
  ];

  /** One bar of a high warble: a trill of a minor third, struck after the kick on each beat, `a` in the first half and `b` in the second. */
  function warble(a, b) {
    return `. ${a}@shim=2 . . . ${a}@shim=1 . . . ${b}@shim=2 . . . ${b}@shim=1 . .`;
  }
  // Under the run the drive layer turns between chips and a warble, bar by bar.
  const DRIVE_RUN = [
    CHIPS_RUN[0], warble('C#6', 'E6'), CHIPS_RUN[2], warble('B5', 'D6'),
    CHIPS_RUN[4], warble('C#6', 'E6'), CHIPS_RUN[6], warble('F5', 'G#5'),
  ];

  /**
   * The patterns of the main song, four bars each (the intro two). The order
   * is an arc: a verse of bass and drums, then one element added at a time
   * on top (the pulse bass's answers, the high answers, the warble of the
   * run, and by the game's speed the chips and the echo), then the chorus,
   * where the high lead sings over a bass that supports it, and the
   * breakdown and the stop as the way back.
   */
  const MAIN_PATTERNS = {
    intro: {
      hook: bars('k . F#2%50=0.5 . k . F#2%60=0.5 . k . F#2%70=0.5 . k . F#2%80=0.5 F#3:pl=0.5',
        'k . F#2%90=0.5 . k . C#3:ho=0.5 . k k k k k C#3:pl,E3:pl F#3:ho,A3:ho G#3:ho_1'),
      top: rest(2),
      pulse: rest(2),
      drums: bars('. . hh . . . hh . . . hh . . . hh hh%50', '. . hh . cl . hh . cl . cl cl cl,cl cl,cl cl,cl cl,cl'),
      drive: rest(2),
    },
    v1: { hook: bars(...HOOK.slice(0, 4)), top: bars(...VERSE_TOP.slice(0, 4)), pulse: bars(...PULSE.slice(0, 4)),
      drums: bars(...repeat(GROOVE, 4)), drive: bars(...CHIPS_HOOK.slice(0, 4)) },
    v2: { hook: bars(...HOOK.slice(4)), top: bars(...VERSE_TOP.slice(4)), pulse: bars(...PULSE2.slice(4)),
      drums: bars(...repeat(GROOVE, 3), FILL), drive: bars(...CHIPS_HOOK.slice(4)) },
    b1: { hook: bars(...HOOK.slice(0, 4)), top: bars(...ANSWER.slice(0, 4)), pulse: bars(...PULSE.slice(0, 4)),
      drums: bars(...repeat(GROOVE_OPEN, 4)), drive: bars(...CHIPS_HOOK.slice(0, 4)) },
    b2: { hook: bars(...HOOK.slice(4)), top: bars(...ANSWER.slice(4)), pulse: bars(...PULSE.slice(4)),
      drums: bars(...repeat(GROOVE_OPEN, 3), FILL_ZAP), drive: bars(...CHIPS_HOOK.slice(4)) },
    r1: { hook: bars(...RUN.slice(0, 4)), top: bars(...RUN_BRIDGES.slice(0, 4)), pulse: bars(...RUN_PULSE.slice(0, 4)),
      drums: bars(...repeat(DRIVE, 4)), drive: bars(...DRIVE_RUN.slice(0, 4)) },
    r2: { hook: bars(...RUN.slice(4)), top: bars(...RUN_BRIDGES.slice(4)), pulse: bars(...RUN_PULSE.slice(4)),
      drums: bars(...repeat(DRIVE, 3), FILL), drive: bars(...DRIVE_RUN.slice(4)) },
    s1: { hook: bars(...SONG_BASS.slice(0, 4)), top: bars(...SONG.slice(0, 4).map((bar) => inVoice(bar, 'ls'))), pulse: rest(4),
      drums: bars(...repeat(GROOVE, 4)), drive: rest(4) },
    s2: { hook: bars(...SONG_BASS.slice(4)), top: bars(...SONG.slice(4).map((bar) => inVoice(bar, 'ls'))), pulse: rest(4),
      drums: bars(...repeat(GROOVE, 3), FILL_ZAP), drive: rest(4) },
    d1: { hook: bars(...BREAK.slice(0, 4)), top: rest(4), pulse: rest(4), drums: rest(4), drive: rest(4) },
    d2: { hook: bars(...BREAK.slice(4)), top: rest(4), pulse: rest(4), drums: rest(4), drive: rest(4) },
    e1: { hook: bars(...HOOK.slice(0, 4)), top: bars(...ANSWER2.slice(0, 4)), pulse: bars(...PULSE2.slice(0, 4)),
      drums: bars(...repeat(DRIVE, 4)), drive: bars(...DRIVE_RUN.slice(0, 4)) },
    e2: { hook: bars(...HOOK.slice(4)), top: bars(...ANSWER2.slice(4)), pulse: bars(...PULSE2.slice(4)),
      drums: bars(...repeat(DRIVE, 3), FILL), drive: bars(...DRIVE_RUN.slice(4)) },
  };

  // The lobby: the hook over a half-time beat, with soft answers and held chords.
  const LOBBY_DRUMS = '. . hh%60 . . . hh%60 . cl . hh%60 . . . hh%60 hh%30';
  /** One bar of a held chord, struck on 1 and again softly on the "and" of 3. */
  const pad = (chord) => `${chord} . . . . . . . . . ${chord}%60 . . . . .`;
  const LOBBY_PADS = [pad('F#4+m9'), pad('D4+maj7'), pad('B3+m9'), pad('C#4+7'), pad('F#4+m9'), pad('D4+maj7'), pad('G#3+m7b5'), pad('F#4+m9')];
  const LOBBY_PATTERNS = {
    l1: { hook: bars(...HOOK.slice(0, 4).map(halfTime)), top: bars(...ANSWER.slice(0, 4)),
      drums: bars(...repeat(LOBBY_DRUMS, 4)), pad: bars(...LOBBY_PADS.slice(0, 4)) },
    l2: { hook: bars(...HOOK.slice(4).map(halfTime)), top: bars(...ANSWER.slice(4)),
      drums: bars(...repeat(LOBBY_DRUMS, 3), '. . hh%60 . . . hh%60 . cl . hh%60 . cl%50 . cl%70 cl'), pad: bars(...LOBBY_PADS.slice(4)) },
  };

  // The sound design, on the 5.6 ms tick.
  const TABLES = {
    bite: { duty: [0.25, 0.125], volume: [1, 0.8], ticks: 3 },                           // A 17 ms bite, then a thin 12.5 %.
    sweep: { duty: [0.2, 0.25, 0.33, 0.5, 0.33, 0.25], ticks: 4 },                       // A duty sweep over 130 ms, then 25 %.
    blip: { transpose: [12, 0], ticks: 2 },                                              // 11 ms an octave up at the attack of an accent.
    rat: { volume: [1, 0.25], ticks: 4, loop: 0 },                                       // A ratchet: the note again every 44 ms.
    drop: { pitch: [26, 19, 14, 10, 7, 5, 3, 2, 1, 0], volume: [1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0], ticks: 2, kill: 16 },
    flick: { pan: [-0.6, 0.6, 0], ticks: 1 },                                            // Left, right, middle in 17 ms.
    swell: { volume: [0.1, 0.3, 0.55, 0.8, 1], ticks: 5 },                               // Grows over 140 ms after the kick.
    shim: { transpose: [0, 3], ticks: 3, loop: 0 },                                     // A minor-third trill at 30 Hz.
    zap: { pitch: [0, -9, -17, -24, -30, -34], volume: [1, 0.9, 0.7, 0.5, 0.3, 0], ticks: 2 },
  };
  // Single-cycle bass waves: static (one wave for the whole note, no sweep),
  // 4-bit and stepped, dirty from the first sample, and each dirty in its own
  // way. Little fundamental (2-14 %), most energy in harmonics 5-16, the
  // weight in 150-800 Hz and the crunch in 0.8-3 kHz; under 5 % above 5 kHz.
  const CLIPPED = { base: 'saw', filter: 'bandpass', cutoff: 0.66, resonance: 0.6, drive: 1, frames: 1 };       // Dense: a hard-clipped band.
  const HOLLOW = { base: 'square', filter: 'bandpass', cutoff: 0.66, resonance: 0.5, drive: 1, frames: 1 };      // Odd harmonics only.
  const FOLDED = { base: 'triangle', fold: 0.3, shift: 0.3, drive: 0.3, frames: 1 };                            // Folded and lopsided.
  const NASAL = { base: 'square', filter: 'bandpass', cutoff: 0.65, resonance: 0.9, drive: 0.7, shift: 0.3, frames: 1 };  // A formant.
  const WIDE = { base: 'square', filter: 'bandpass', cutoff: 0.74, resonance: 0.75, drive: 1, shift: 0.3, frames: 1 };   // Wide and growling.
  const DRUMS = {
    k: { wave: 'triangle', note: 'A2', volume: 0.45, table: 'drop', release: 0.005, with: 'click' },
    click: { wave: 'noise', note: 'C8', volume: 0.4, envelope: [[1, 0.001], [0, 0.025]] },
    cl: { wave: 'noise', note: 'A6', volume: 0.7, table: 'flick', envelope: [[1, 0.001], [0.35, 0.02], [0, 0.16]] },
    hh: { wave: 'noise', note: 'C8', volume: 0.35, envelope: [[1, 0.001], [0, 0.028]] },
    oh: { wave: 'noise', note: 'C8', volume: 0.35, envelope: [[1, 0.001], [0.4, 0.02], [0, 0.09]] },
    zp: { wave: 'triangle', note: 'C6', volume: 0.6, table: 'zap', release: 0.01 },
  };
  // The bass voices, level-matched alone on the same notes (K-weighted, within 1.5 LU).
  const BASS_VOICES = {
    gr: { wave: 'synth', volume: 0.8, release: 0.005, glide: 0.04, vibratoDelay: 0.15, synth: CLIPPED },
    ho: { wave: 'synth', volume: 0.8, release: 0.005, glide: 0.04, synth: HOLLOW },
    pl: { wave: 'synth', volume: 0.8, release: 0.005, glide: 0.04, synth: FOLDED },
    re: { wave: 'synth', volume: 0.8, release: 0.005, glide: 0.06, synth: NASAL },
    wo: { wave: 'synth', volume: 0.8, release: 0.005, glide: 0.04, vibratoDelay: 0.18, synth: WIDE },
    // The one voice that moves: it grows after the kick, in the breakdown only.
    sw: { wave: 'synth', volume: 0.68, table: 'swell', release: 0.02, synth: CLIPPED },
  };
  // The plain square of the bridges.
  const BRIDGE_VOICE = { wave: 'pulse50', volume: 0.75, decay: 0.08, sustain: 0.5, release: 0.02, glide: 0.03 };
  // The high voice of the answers and the song: a pulse whose width sweeps.
  const ANSWER_VOICE = { wave: 'pulse25', volume: 0.6, table: 'sweep', decay: 0.12, sustain: 0.6, release: 0.03, glide: 0.04, vibrato: [0.18, 6], vibratoDelay: 0.16 };

  Kit.sound.define({
    effects: {
      // The round starts, on the beat after the count: F# minor climbs to a held C#.
      go: { level: 'reward', trim: -1, parts: [
        { wave: 'pulse25', note: 'C#5', length: 0.05 },
        { wave: 'pulse25', note: 'F#5', length: 0.05 },
        { wave: 'pulse25', note: 'A5', length: 0.05 },
        { wave: 'pulse25', note: 'C#6', length: 0.24, decay: 0.24, sustain: 0.2, vibrato: [0.2, 7] },
      ] },
      // A jump from a roof: a quick rise of a fourth, above the lead's range. Player 2 plays it a fourth higher.
      jump: { level: 'action', trim: 1.4, vary: 0.15, wave: 'pulse25', note: 'C#6', slide: 5, slideTime: 0.08, length: 0.11, decay: 0.11, sustain: 0.35 },
      // The jump in the air: a thin, fast arpeggio up an octave and a puff of air.
      airjump: { level: 'action', vary: 0.1, parts: [
        { wave: 'pulse12', note: 'C#6', arp: [0, 5, 12], arpRate: 40, length: 0.13, decay: 0.13, sustain: 0.3 },
        { wave: 'noise', note: 'C7', at: 0, volume: 0.3, length: 0.06, decay: 0.06, sustain: 0 },
      ] },
      // Feet on a roof after a jump: a soft, low thump.
      land: { level: 'ui', trim: 5.2, vary: 0.2, parts: [
        { wave: 'triangle', note: 'C#4', slide: -12, length: 0.08, decay: 0.08, sustain: 0 },
        { wave: 'noise', note: 'E6', at: 0, volume: 0.5, length: 0.05, decay: 0.05, sustain: 0 },
      ] },
      // One footstep: a short, quiet tick in time with the run (texture: it repeats up to 10 times a second).
      step: { level: 'texture', trim: 8.4, vary: 0.3, gap: 0.05, wave: 'noise', note: 'F6', length: 0.03, decay: 0.03, sustain: 0 },
      // A jump that only just clears a vent: a bright ping up a fifth.
      near: { level: 'action', trim: -1.5, parts: [
        { wave: 'pulse12', note: 'C#6', length: 0.05 },
        { wave: 'pulse12', note: 'G#6', length: 0.14, decay: 0.14, sustain: 0, vibrato: [0.3, 10] },
      ] },
      // Each 100 m: a note and its octave. The game moves it one note up F# minor for each milestone.
      milestone: { level: 'reward', trim: -1.1, parts: [
        { wave: 'pulse25', note: 'F#5', length: 0.07 },
        { wave: 'pulse25', note: 'F#6', length: 0.2, decay: 0.2, sustain: 0.1 },
      ] },
      // The run is longer than the best: A major climbs, the relative major of F# minor.
      best: { level: 'reward', trim: -1.9, parts: [
        { wave: 'pulse25', note: 'A5', length: 0.06 },
        { wave: 'pulse25', note: 'C#6', length: 0.06 },
        { wave: 'pulse25', note: 'E6', length: 0.06 },
        { wave: 'pulse25', note: 'A6', length: 0.22, decay: 0.22, sustain: 0.2, vibrato: [0.25, 8] },
      ] },
      // A runner falls or hits a wall: a thud and a falling whistle.
      fall: { level: 'impact', trim: -2.4, parts: [
        { wave: 'noise', note: 'D6', length: 0.16, decay: 0.16, sustain: 0 },
        { wave: 'triangle', note: 'A4', at: 0, slide: -24, length: 0.2, decay: 0.2, sustain: 0 },
        { wave: 'pulse25', note: 'B5', at: 0.03, slide: -14, length: 0.36, decay: 0.36, sustain: 0 },
      ] },
      // A runner hits a red vent: a buzz of hot metal, a hiss, and a falling tone.
      vent: { level: 'impact', trim: 0.7, parts: [
        { wave: 'metal', note: 'A5', length: 0.26, decay: 0.26, sustain: 0 },
        { wave: 'noise', note: 'C7', at: 0, length: 0.12, decay: 0.12, sustain: 0, volume: 0.8 },
        { wave: 'pulse50', note: 'F5', at: 0, slide: -12, length: 0.22, decay: 0.22, sustain: 0, volume: 0.6 },
      ] },
      // The end screen goes back to the lobby (the kit's 'select', in F# minor).
      select: { level: 'ui', parts: [
        { wave: 'pulse25', note: 'C#6', length: 0.05 },
        { wave: 'pulse25', note: 'F#6', length: 0.08, decay: 0.08, sustain: 0 },
      ] },
    },
    songs: {
      // The run: 2 bars of intro, then a loop of 48 bars (73.8 s at 156, 67 s at 172):
      // V (8, the verse: the bass hook, square bridges, the pulse bass answers in bars 5-8)
      // B (8, the hook with high answers) R (8, the bass runs, a warble and chips on top)
      // S (8, the chorus: the high lead sings, the bass supports) D (8, the breakdown: bass and
      // kick, then a bar of silence) E (8, the hook with the answers in the pulse bass and in zips).
      // The hook channel (kick and bass) is the lead of the song.
      main: {
        tempo: 156,
        trim: 2.9,
        tables: TABLES,
        instruments: {
          ld: ANSWER_VOICE,
          ls: { ...ANSWER_VOICE, volume: 0.45 },
          sq: BRIDGE_VOICE,
          pb: { wave: 'pulse12', volume: 0.4, table: 'bite', release: 0.01, glide: 0.04, vibrato: [0.2, 6], vibratoDelay: 0.15 },
          ch: { wave: 'pulse12', volume: 0.6, arpRate: 60, release: 0.01 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          hook: { instrument: 'gr', role: 'lead' },
          top: { instrument: 'ld', role: 'harmony' },
          pulse: { instrument: 'pb', role: 'bass', choke: { by: 'hook', instrument: 'k' } },
          drums: { role: 'drums' },
          drive: { instrument: 'ch', role: 'harmony', layer: 1, pan: -0.3 },
          echo: { instrument: 'ch', role: 'harmony', layer: 2, pan: 0.3, echo: { from: 'top', rows: 3, volume: 0.5 } },
        },
        patterns: MAIN_PATTERNS,
        order: ['intro', 'v1', 'v2', 'b1', 'b2', 'r1', 'r2', 's1', 's2', 'd1', 'd2', 'e1', 'e2'],
        loop: 1,
      },
      // The lobby: the hook over a half-time beat with soft answers, two passes of 8 bars (24.6 s).
      lobby: {
        tempo: 156,
        trim: 2.8,
        tables: TABLES,
        instruments: {
          ld: { ...ANSWER_VOICE, wave: 'pulse50', volume: 0.6, attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.08 },
          sq: BRIDGE_VOICE,
          st: { wave: 'pulse12', volume: 0.5, arpRate: 20, decay: 0.6, sustain: 0.3, release: 0.05 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          hook: { instrument: 'gr', role: 'lead' },
          top: { instrument: 'ld', role: 'harmony' },
          drums: { role: 'drums' },
          pad: { instrument: 'st', role: 'harmony' },
        },
        patterns: LOBBY_PATTERNS,
        order: ['l1', 'l2', 'l1', 'l2'],
        loop: 0,
      },
      // The count before the run: the hook's first call, and a blip on each of the three beats.
      countin: {
        tempo: 156,
        trim: 3,
        tables: TABLES,
        instruments: {
          ld: { wave: 'pulse25', table: 'sweep', decay: 0.1, sustain: 0.4, release: 0.03 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          hook: { instrument: 'gr', role: 'lead' },
          top: { instrument: 'ld', role: 'harmony' },
          drums: { role: 'drums' },
        },
        patterns: { count: {
          hook: 'k F#2=1.5 . F#3:pl=0.5 k E3:ho^1 C#3=2 . k . C#3:pl=0.5 E3:ho',
          top: 'C#6=0.5 . . . C#6=0.5 . . . F#6=0.5 . . .',
          drums: '. . hh . . . hh . cl cl,cl cl,cl cl,cl',
        } },
        order: ['count'],
        loop: null,
      },
      // A win or a new best: the hook's call in F# major, a high answer that slides up to F#, and a held wide note.
      win: {
        tempo: 156,
        trim: 2.5,
        tables: TABLES,
        instruments: {
          ld: { ...ANSWER_VOICE, volume: 0.5, sustain: 0.7, release: 0.1 },
          st: { wave: 'pulse12', volume: 0.4, arpRate: 40, decay: 0.4, sustain: 0.4, release: 0.1 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          hook: { instrument: 'gr', role: 'lead' },
          top: { instrument: 'ld', role: 'harmony' },
          drums: { role: 'drums' },
          pad: { instrument: 'st', role: 'harmony' },
        },
        patterns: { fanfare: {
          hook: bars('k F#2=1.5 . F#3:pl=0.5 k F3:ho^1 C#3=2 . k . . . k A#2:pl=0.5 B2:ho C#3>D#3%60',
            'k F#2 . C#3:pl=0.5 F#3:wo* . . . . . . . . . . -'),
          top: bars('. . . . . . . . . C#6=0.5 F6>F#6=1.5 . . . . .', '. . . . A#5,C#6 F#6* . . . . . . . . . -'),
          drums: bars('. . hh . cl . hh . . . hh . cl . hh hh', '. . hh . cl . cl,cl cl,cl cl . . . . . . .'),
          pad: bars('F#4+maj7 . . . . . . . B3+maj7 . . . . . . .', 'C#4+7 . . . F#4+maj7 . . . . . . . . . . -'),
        } },
        order: ['fanfare'],
        loop: null,
      },
      // The end of a run with no win: the hook's call, slow and soft, a falling answer, and the root held low.
      over: {
        tempo: 156,
        trim: 3.5,
        tables: TABLES,
        instruments: {
          ld: { wave: 'pulse50', attack: 0.01, decay: 0.4, sustain: 0.5, release: 0.15, glide: 0.05, vibrato: [0.15, 5], vibratoDelay: 0.2 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          hook: { instrument: 'gr', role: 'lead' },
          top: { instrument: 'ld', role: 'harmony' },
          drums: { role: 'drums' },
        },
        patterns: { fall: {
          hook: bars('k F#2=1.5 . F#3:pl=0.5 . E3:ho^1 C#3=2 . . . . . . . . .', 'k B2:ho . . . A2:pl . . k F#2:wo* . . . . . -'),
          top: bars('. . . . . . . . . A5_2=2 . . . . . .', '. . . . . . . . . . . . . . . .'),
          drums: bars('. . . . cl . . . . . . . cl . . .', '. . . . cl . . . . . . . - . . .'),
        } },
        order: ['fall'],
        loop: null,
      },
    },
  });
})();
