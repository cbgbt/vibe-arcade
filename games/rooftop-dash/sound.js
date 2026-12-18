// sound.js: the songs and effects of Rooftop Dash, as data for Kit.sound.define().
//
// The music is chip dance music that is centered on its bass, for a night
// chase over the roofs: F# minor, 156 beats a minute, and faster with the run
// (the game sets the tempo to 172 at the top speed).
//
// - main: the run. A gritty wave bass that changes its voice from note to
//   note, jumps octaves, slides, and is cut hard by the kick (kick and bass
//   share one channel, as on a Game Boy); a thin pulse bass with a duty
//   "bite"; claps on 2 and 4 and off-beat hats. Over it a lead hook that
//   trades the foreground with the bass in 8-bar blocks. The speed of the run
//   brings in the chord stabs and arpeggios (layer 1) and an echo of the lead
//   (layer 2).
// - lobby: the hook at half speed over a half-time beat, soft.
// - countin: three beats, the hook's first notes, the bass climbing to the run.
// - win, over: two bars each that quote the hook, in F# major and in F# minor.
//
// The hook (bar 1 of the run): a note, its lower neighbor and the note again,
// a climb of a third, a step down, and a fall of a fifth to the seventh of
// the chord, in the rhythm 3-3-2-2-2-4 sixteenths. The run states it, answers
// it over the next chords, sequences it up, inverts it at the peak of the
// second A, and the bridge carries the same rhythm to the top of the song.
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

  /** Return the rows of `text` at half speed: each row is followed by a '.', so that one bar becomes two. */
  function augment(text) {
    return text.split(' | ').map((bar) => {
      const rows = bar.trim().split(/\s+/).flatMap((row) => [row, '.']);
      return `${rows.slice(0, 16).join(' ')} | ${rows.slice(16).join(' ')}`;
    }).join(' | ');
  }

  // ------------------------------------------------------------ the lead

  // A: the hook, its answer, its sequence up, and a half close on C#7; then
  // the hook with a higher end, and a turnaround (Amaj7, C#7) back to F#m.
  // Chords: F#m9 | Dmaj7 | Bm9 | C#7sus4 C#7 || F#m9 | Dmaj7 | Bm7 E7 | Amaj7 C#7
  const LEAD_A = [
    'A5 . . G#5 . . A5 . C#6 . B5 . E5 . - .',
    'F#5 . . E5 . . F#5 . A5 . C#6 . . . B5 A5,B5',
    'C#6 . . B5 . . C#6 . E6 . D6 . A5 . . G#5,A5',
    'B5 . . A5 . . F#5 . F5 . G#5 . B5,C#6,B5,G#5 . F5 -',
    'A5 . . G#5 . . A5 . C#6 . E6 . D6 C#6 . -',
    'B5 . . A5 . . F#5 . A5 . E5 . F#5 . G#5,A5 B5',
    'D6 . . C#6 . . B5 . G#5 . B5 . D6 . . C#6',
    '. . . . B5 . A5 . G#5 . F5 . G#5 . B5 -',
  ];
  // A': the hook with a run, the answer climbing, the sequence to F#6, a scale
  // run to a b9; then the hook inverted (the peak, F#6), a fall, and a full
  // close on F#m that hands the foreground to the bass.
  // Chords: F#m9 | Dmaj7 | Bm9 | C#7 || F#m9 | Dmaj7 | G#m7b5 C#7 | F#m9
  const LEAD_A2 = [
    'A5 . . G#5 . . A5 . C#6 . B5 . E5 . F#5,G#5 A5,C6',
    'C#6 . . A5 . . F#5 . A5 . C#6 . E6 . . -',
    'D6 . . C#6 . . D6 . F6,F#6 . E6 . B5 . . C#6,B5',
    'A5 . . G#5 . . F5 . C#5,D5 E5,F5 G#5 . B5 . C#6>D6 .',
    'C#6 . . D6 . . C#6 . A5 . B5 . F#6 . . .',
    'E6 . . C#6 . . A5 . F#5 . A5 . E5 . . .',
    'D6 . . B5 . . G#5 . F5 . G#5 . B5 . A5 G#5',
    'F#5* . . . . . . . - . . . . . . .',
  ];
  // B: the bass has the foreground; the lead answers it with short ratchets,
  // zips and slides in the second half of every other bar.
  // Chords: F#m | F#m | Dmaj7 | E || F#m | F#m | Bm7 | C#7
  const LEAD_B = [
    '- . . . . . . . . . . . . . . .',
    '. . . . . . . . C#6@rat . . B5,A5 F#5 . A5>B5 -',
    '. . . . . . . . . . . . A6,F#6,D6,A5 - . .',
    '. . . . . . . . B5@rat . . G#5,A5 B5 . E6>D6 -',
    '. . . . . . . . . . . . . . . .',
    '. . . . . . . . C#6@rat . . E6,C#6 A5 . C#6>E6 -',
    '. . . . . . . . . . . . B5,C#6,D6,E6 F#6 . -',
    'F5 . G#5 . B5 . D6 . C#6 . B5 . G#5 . B5,C#6 D6,D#6',
  ];
  // C: the bridge in the light of the relative major; the hook's rhythm in
  // sequence, down through E6 and C#m7, the secondary dominant F#7, and the
  // peak of the song (A6) over Bm9, then a close on C#7b9.
  // Chords: Dmaj7 | E6 | C#m7 | F#7 || Bm9 | E9 | Amaj7 Dmaj7 | G#m7b5 C#7b9
  const LEAD_C = [
    'E6 . . C#6 . . D6 . E6 . F#6 . E6 . A5 .',
    'B5 . . G#5 . . A5 . B5 . C#6 . B5 . G#5 .',
    'G#5 . . E5 . . F#5 . G#5 . B5 . . . A5 A#5',
    '. . . C#6 . . E6 . . . D6 . C#6 . A#5 .',
    'D6 . . A6 . . F#6 . E6 . D6 . C#6 . . .',
    'B5 . . D6 . . F#6 . E6 . D6 . B5 . G#5 .',
    'A5 . . C#6 . . E6 . F6 F#6 . . E6 . C#6 .',
    'B5 . . D6 . . G#5 . F5 . G#5 . B5 . D6 -',
  ];
  // The stop bar of the breakdown: silence, then a run of 64ths into the hook.
  const LEAD_STOP = '- . . . . . . . . . . . C#5,E5,F#5,G#5 . - .';

  // ------------------------------------------------------------ the bass
  // Kick and bass share the channel: 'k' cuts the note that sounds, and the
  // bass comes back one 16th later with a new note. Voices: gr gritty (the
  // channel's own), ho hollow, pl pluck (A2 and up), re reedy, sw swell.

  // A: the bass under the hook: four on the floor, a root after each kick,
  // an octave or a chord tone in the hollow and pluck voices, a walk into
  // the next chord.
  const BASS_A = [
    'k F#2 F#2 F#3 k F#2 . F#2 k F#2 F#2 A2:pl k F#2 E2>F#2 C#3:ho',
    'k D3 D3 D2 k D3 . D3 k D3 D3 F#3:pl k D3 C#3>D3 A2:ho',
    'k B2^1 B2 B3:ho k B2 . B2 k B2 B2 B2>B3 k B2 A2>B2 F#3:ho',
    'k C#3 C#3 C#2 k C#3 . F#3:pl k C#3 C#3 F3:pl k C#3 G#2:ho E3>F#3',
    'k F#2 F#2 F#3 k F#2 . F#2 k F#2 F#2>F#3 F#2 k A2:pl B2:pl C#3:pl',
    'k D3^2 D3 D2 k D3 . A3:ho k D3 D3 F#3:pl k E3>D3 D3 C#3:ho',
    'k B2 B2 B3 k B2 . D3:pl k E2 E2 E3:ho k E2 E2 G#2:re',
    'k A2 A2 A3 k A2 . C#3:pl k C#3 C#3 C#2:re k C#3 G#3:ho C#3>F#2',
  ];
  // A': more octave jumps and a beat with a longer gap after the kick.
  const BASS_A2 = [
    'k F#2 F#3 F#2 k . F#2 F#2 k F#2 F#3:ho F#2 k F#2 A2:pl C#3:pl',
    'k D3 D2 D3 k . D3 D3 k D3 D2:re D3 k D3 E3:pl F#3:pl',
    'k B2 B3 B2 k . B2 B2 k B2 B3:ho B2 k B2 C#3:pl D3:pl',
    'k C#3 C#2 C#3 k . C#3 C#3 k F3:pl G#3:pl C#3 k D3>C#3 C#3 G#2:re',
    'k F#2 F#3 F#2 k . F#2 F#2 k F#2 F#3:ho F#2 k E3:pl F#3:pl C#3',
    'k D3 D2 D3 k . D3 D3 k D3 D2:re D3 k C#3:pl B2:pl A2:pl',
    'k G#2 G#3 G#2 k . G#2 B2:pl k C#3 C#2:re C#3 k F3:pl G#3:pl B3:pl',
    'k F#2 F#3:ho F#2 k F#2 F#2 F#2 k F#3:ho E3:ho C#3:pl k A2:ho G#2 F#2>F#3',
  ];
  // B: the bass in front. A broken kick (on 1, then on changing 16ths) cuts a
  // bass on most 16ths; it climbs and sings in the second bar of each pair.
  const BASS_B = [
    'k F#2^2 F#2 F#3:ho F#2 F#2 k F#2 F#3 F#2 k F#2>F#3 F#2 C#3:ho E3:ho F#2',
    'k F#2 A2:pl k F#2 F#2 F#3:ho G#3:ho k A3:ho G#3:ho k F#3:ho F#2 E2>F#2 C#3:ho',
    'k D3 D3 D2:re D3 D3 k D3 A3:ho D3 k D2>D3:re D3 C#3:pl A2:pl D3',
    'k E2 E3 k E2 E2 B2:pl E3:pl k G#2:re B2:re k E2 E3 D3:pl F2>F#2',
    'k F#2^2 F#2 F#3:ho F#2 F#2 k F#2 F#3 F#2 k F#2>F#3 F#2 A3:ho G#3:ho E3:ho',
    'k F#2 F#3 k F#2 F#2 C#3:pl E3:pl k F#2@blip F#2 k B2:ho A2:ho G#2:re A2:re',
    'k B2^2 B2 B3:ho B2 B2 k B2 D3 B2 k B2>B3 B2 F#3:ho A3:ho B2',
    'k C#3 C#2:re k C#3 F3:pl k G#3:ho k B3:pl k C#3 k C#4:ho k G#2:re',
  ];
  // C: four on the floor again; the bass walks with chromatic approach notes
  // into each new chord under the bridge.
  const BASS_C = [
    'k D3 D3 A2 k D3 . D2:re k D3 D3 F#3:ho k E3:ho D3 D#3>E3',
    'k E2 E2 E3 k E2 . C#3:pl k E2 E2 B2:ho k G#2:ho B2 C3>C#3',
    'k C#3 C#3 C#2 k C#3 . E3:pl k C#3 C#3 G#2:ho k B2:ho G#2 F2>F#2',
    'k F#2 F#2 F#3 k F#2 . A#2:pl k F#2 F#2 E3:ho k E3:ho C#3:ho A#2',
    'k B2 B2 B3 k B2 . D3:pl k B2 B2 F#3:ho k A2:ho B2 D#3>E3',
    'k E2 E2 E3 k E2 . G#2:re k E2 E2 D3:ho k F#3:ho E3 G#2>A2',
    'k A2 A2 A3 k A2 . C#3:pl k D3 D3 D2:re k F#3:pl D3 A2>G#2',
    'k G#2 G#2 G#3 k G#2 . D3:pl k C#3 C#3 C#2:re k D3:pl F3:pl G#3:pl',
  ];
  // D: the breakdown, bass and kick alone. A swell after a kick on 1 and 3,
  // then more kicks bar by bar, a roll, and a bar of silence.
  const BASS_D = [
    'k . F#2:sw . . . F#2 F#3 k . F#2:sw . . F#2 F#2 C#3:ho',
    'k . F#2:sw . . . F#2 E3:pl k . F#2:sw . . F#2 E2>F#2 A2:ho',
    'k . D3:sw . . . D3 D2:re k . D3:sw . . D3 D3 A3:ho',
    'k . D3:sw . . . D3 C#3:pl k . D3:sw D3 k D3 E3:pl F#3:ho',
    'k B2 B2 B3:ho . B2 B2 . k B2 B2 F#3:ho k B2 A2>B2 B2',
    'k C#3 C#3 C#2:re k C#3 C#3 F3:pl k C#3 C#3 G#2:re k C#3 B2>C#3 C#3',
    'k C#3 k C#3 k C#3 k F3:pl k G#3:ho k C#3 k k k k',
    '- . . . . . . . . . . . . . . .',
  ];
  // E: the hook returns over a new bass: a broken kick in every bar, the bass
  // on almost every 16th, a pitch blip on some roots.
  const BASS_E = [
    'k F#2^2 F#2 F#3:ho F#2 F#2 k C#3 F#2 F#2 k F#2@blip F#2 F#3:ho F#2 E2>F#2',
    'k D3 D2 k D3 D3 A2:pl F#3:ho k C#3:pl D3 k D2>D3 D3 A2:ho C#3:ho',
    'k B2^2 B2 B3:ho B2 B2 k F#3 B2 B2 k B2@blip B2 B3:ho A3:ho G#3:ho',
    'k C#3 C#2 k C#3 C#3 F#3:pl F3:pl k C#3 C#3 k G#3:ho F3:ho C#3 G#2:re',
    'k F#2 F#2 F#3:ho F#2 F#2 k C#3 F#2 F#2 k F#2@blip A3:ho G#3:ho F#3:ho C#3',
    'k D3 D2 k D3 D3 A2:pl F#3:ho k C#3:pl D3 k D2>D3 D3 E3:pl C#3:pl',
    'k B2 B2 B3:ho B2 A2 k E2 E2 E3:ho k E2 E2 G#2:re B2:re D3:re',
    'k A2 A3:ho k C#3:pl E3:pl k A2 k C#3 k F3:pl k G#3:ho k C#3>F#2',
  ];

  // ------------------------------------------------------- the pulse bass
  // A thin pulse an octave over the bass, with a duty bite at each attack:
  // off-beat eighths under the hook, the bass's own figures when it leads.
  const PULSE_A = [
    '. . F#3 . . . A3 . . . F#3 . . . E3 .',
    '. . D3 . . . F#3 . . . D3 . . . C#3 .',
    '. . B3 . . . D3 . . . B3 . . . A3 .',
    '. . C#3 . . . F#3 . . . F3 . . . G#3 .',
    '. . F#3 . . . A3 . . . F#3 . . . C#3 .',
    '. . D3 . . . F#3 . . . D3 . . . E3 .',
    '. . B3 . . . D3 . . . E3 . . . D3 .',
    '. . A3 . . . C#3 . . . C#3 . . . B3 .',
  ];
  const PULSE_B = [
    '. F#3 . F#4 . E4 . F#3 F#4 . . F#3>F#4 . C#4 E4 .',
    '. F#3 A3 . F#3 F#4 . G#4 . A4 G#4 . F#4 E4 E4 C#4',
    '. D4 . D3 . A3 . D4 C#4 . . D3>D4 . F#4 A4 .',
    '. E3 E4 . E3 B3 E4 . . G#3 B3 . E4 D4 E4 F4',
    '. F#3 . F#4 . E4 . F#3 F#4 . . F#3>F#4 . A4 G#4 E4',
    '. F#3 F#4 . F#3 C#4 E4 F#4 . F#3 A3 . B3 A3 G#3 A3',
    '. B3 . B4 . A4 . B3 D4 . . B3>B4 . F#4 A4 .',
    '. C#4 C#3 . C#4 F4 . G#4 . B4 . C#4 . C#4 . G#3',
  ];
  const PULSE_E = [
    '. F#3 F#4 . A3 F#3 . C#4 F#3 E4 . F#3 F#4 . E4 C#4',
    '. D4 D3 . D4 A3 D4 F#4 . D4 C#4 . D3>D4 . A3 C#4',
    '. B3 B4 . D4 B3 . F#4 B3 C#4 . B3 B4 . A4 G#4',
    '. C#4 C#3 . C#4 F#4 C#4 F#4 . C#4 F4 . G#4 F4 C#4 G#3',
    '. F#3 F#4 . A3 F#3 . C#4 F#3 E4 . F#3 A4 G#4 F#4 C#4',
    '. D4 D3 . D4 A3 D4 F#4 . D4 C#4 . D3>D4 . E4 C#4',
    '. B3 B4 . D4 A3 . E3 E4 . . G#3 B3 D4 E4 G#3',
    '. A3 A4 . C#4 E4 . A3 . C#4 . F4 . G#4 . C#4',
  ];

  // C: the guide tones of the bridge's chords (thirds and sevenths) on the off-beats.
  const PULSE_C = [
    '. . F#3 . . . C#4 . . . F#3 . . . A3 .',
    '. . G#3 . . . C#4 . . . G#3 . . . B3 .',
    '. . E3 . . . B3 . . . E3 . . . G#3 .',
    '. . A#3 . . . E4 . . . A#3 . . . C#4 .',
    '. . D4 . . . A3 . . . D4 . . . C#4 .',
    '. . G#3 . . . D4 . . . F#3 . . . D4 .',
    '. . C#4 . . . G#3 . . . F#3 . . . C#4 .',
    '. . B3 . . . F#3 . . . F3 . . . B3 .',
  ];

  // ------------------------------------------- stabs and arpeggios (layer 1)
  // Chords from one note as fast arpeggios: stabs on the off-beats under the
  // hook, an arpeggio line in sixteenths under the bass, stabs in the bridge.
  /** One bar of stabs on the off-beats: `chord` (a note with a chord mark) on rows 2, 7 (short) and 10. */
  function stabs(chord, second = chord) {
    return `. . ${chord} . . . . ${chord}=0.5 . . ${second} . . . . .`;
  }
  const STABS_A = [
    stabs('F#4+m9'), stabs('D4+maj7'), stabs('B3+m9'), stabs('C#4+sus4', 'C#4+7'),
    stabs('F#4+m9'), stabs('D4+maj7'), stabs('B3+m7', 'E4+7'), stabs('A3+maj7', 'C#4+7'),
  ];
  const STABS_A2 = [
    stabs('F#4+m9'), stabs('D4+maj7'), stabs('B3+m9'), stabs('C#4+7'),
    stabs('F#4+m9'), stabs('D4+maj7'), stabs('G#3+m7b5', 'C#4+7'), stabs('F#4+m9'),
  ];
  const ARP_B = [
    'F#4 A4 C#5 E5 A4 C#5 E5 G#5 C#5 E5 G#5 E5 C#5 A4 F#4 C#4',
    'F#4 A4 C#5 E5 A4 C#5 E5 A5 G#5 E5 C#5 A4 G#4 E4 C#4 A3',
    'D4 F#4 A4 C#5 F#4 A4 C#5 E5 A4 C#5 E5 C#5 A4 F#4 D4 A3',
    'E4 G#4 B4 D5 G#4 B4 D5 E5 F#5 E5 D5 B4 G#4 E4 D4 B3',
    'F#4 A4 C#5 E5 A4 C#5 E5 G#5 C#5 E5 G#5 E5 C#5 A4 F#4 C#4',
    'F#4 A4 C#5 E5 A4 C#5 E5 A5 G#5 E5 C#5 A4 G#4 E4 C#4 A3',
    'B3 D4 F#4 A4 D4 F#4 A4 C#5 F#4 A4 C#5 A4 F#4 D4 B3 F#3',
    'C#4 F4 G#4 B4 F4 G#4 B4 D5 C#5 B4 G#4 F4 C#4 G#3 F4 G#4',
  ];
  const STABS_C = [
    stabs('D4+maj7'), stabs('E4+6'), stabs('C#4+m7'), stabs('F#4+7'),
    stabs('B3+m9'), stabs('E4+9'), stabs('A3+maj7', 'D4+maj7'), stabs('G#3+m7b5', 'C#4+7'),
  ];

  // ------------------------------------------------------------- drums
  // Claps on 2 and 4, hats on the off-beat eighths with ghost notes between.
  // The kick is in the bass channel.
  const GROOVE = '. hh%35 hh . cl hh%35 hh . . hh%35 hh . cl hh%35 hh hh%50';
  const GROOVE_OPEN = '. hh%35 oh . cl hh%35 hh . . hh%35 oh . cl hh%35 hh hh%50';
  const DRIVE = 'hh%60 hh%35 oh hh%35 cl hh%35 hh hh%60 hh%35 hh%35 oh hh%35 cl hh%35 hh hh%60';
  const FILL = '. hh%35 hh . cl hh%35 hh . cl . cl cl%70 cl cl,cl%60 cl,cl cl,cl';
  const FILL_ZAP = '. hh%35 hh . cl hh%35 hh . zp . zp . cl zp cl,cl cl,zp';
  /** `count` bars of the same drum bar. */
  const repeat = (bar, count) => Array(count).fill(bar);

  /** The patterns of the main song: four bars each (the intro two). */
  const MAIN_PATTERNS = {
    intro: {
      lead: bars('- . . . . . . . . . . . . . . .', '. . . . . . . . . . . . C#5,E5,F#5,G#5 . - .'),
      bass: bars(BASS_A[0], 'k F#2 . F#3:ho k F#2 A2:pl . k C#3 . C#2:re k C#3 k C#3'),
      pulse: rest(2),
      drums: bars('. . hh . . . hh . . . hh . . . hh hh%50', '. . hh . cl . hh . cl . cl cl cl,cl cl,cl cl,cl cl,cl'),
    },
    a1: { lead: bars(...LEAD_A.slice(0, 4)), bass: bars(...BASS_A.slice(0, 4)), pulse: bars(...PULSE_A.slice(0, 4)),
      drums: bars(...repeat(GROOVE, 4)), counter: bars(...STABS_A.slice(0, 4)) },
    a2: { lead: bars(...LEAD_A.slice(4)), bass: bars(...BASS_A.slice(4)), pulse: bars(...PULSE_A.slice(4)),
      drums: bars(...repeat(GROOVE, 3), FILL), counter: bars(...STABS_A.slice(4)) },
    a3: { lead: bars(...LEAD_A2.slice(0, 4)), bass: bars(...BASS_A2.slice(0, 4)), pulse: bars(...PULSE_A.slice(0, 4)),
      drums: bars(...repeat(GROOVE_OPEN, 4)), counter: bars(...STABS_A2.slice(0, 4)) },
    a4: { lead: bars(...LEAD_A2.slice(4)), bass: bars(...BASS_A2.slice(4)), pulse: bars(...PULSE_A.slice(4)),
      drums: bars(...repeat(GROOVE_OPEN, 3), FILL_ZAP), counter: bars(...STABS_A2.slice(4)) },
    b1: { lead: bars(...LEAD_B.slice(0, 4)), bass: bars(...BASS_B.slice(0, 4)), pulse: bars(...PULSE_B.slice(0, 4)),
      drums: bars(...repeat(DRIVE, 4)), counter: bars(...ARP_B.slice(0, 4)) },
    b2: { lead: bars(...LEAD_B.slice(4)), bass: bars(...BASS_B.slice(4)), pulse: bars(...PULSE_B.slice(4)),
      drums: bars(...repeat(DRIVE, 3), FILL), counter: bars(...ARP_B.slice(4)) },
    c1: { lead: bars(...LEAD_C.slice(0, 4)), bass: bars(...BASS_C.slice(0, 4)), pulse: bars(...PULSE_C.slice(0, 4)),
      drums: bars(...repeat(GROOVE_OPEN, 4)), counter: bars(...STABS_C.slice(0, 4)) },
    c2: { lead: bars(...LEAD_C.slice(4)), bass: bars(...BASS_C.slice(4)), pulse: bars(...PULSE_C.slice(4)),
      drums: bars(...repeat(GROOVE_OPEN, 3), FILL_ZAP), counter: bars(...STABS_C.slice(4)) },
    d1: { lead: rest(4), bass: bars(...BASS_D.slice(0, 4)), pulse: rest(4), drums: rest(4), counter: rest(4) },
    d2: { lead: bars(rest(3), LEAD_STOP), bass: bars(...BASS_D.slice(4)), pulse: rest(4), drums: rest(4), counter: rest(4) },
    e1: { lead: bars(...LEAD_A.slice(0, 4)), bass: bars(...BASS_E.slice(0, 4)), pulse: bars(...PULSE_E.slice(0, 4)),
      drums: bars(...repeat(DRIVE, 4)), counter: bars(...STABS_A.slice(0, 4)) },
    e2: { lead: bars(...LEAD_A.slice(4)), bass: bars(...BASS_E.slice(4)), pulse: bars(...PULSE_E.slice(4)),
      drums: bars(...repeat(DRIVE, 3), FILL), counter: bars(...STABS_A.slice(4)) },
  };

  // The lobby: the hook and its close at half speed, over a half-time beat.
  // Chords, two bars each: F#m9 | Dmaj7 | Bm9 | C#7sus4, C#7 || F#m9 | Dmaj7 | G#m7b5, C#7 | F#m9
  const LOBBY_BASS = [
    'k . F#2:ho . F#3:pl . . . k . F#2:ho . C#3:pl . E3:ho .',
    'k . F#2:ho . A2:pl . C#3:ho . k . F#2:ho . E3:pl . G#2:ho .',
    'k . D3:ho . D2:re . . . k . D3:ho . A2:pl . C#3:ho .',
    'k . D3:ho . F#3:pl . A2:ho . k . D3:ho . E3:pl . C#3:ho .',
    'k . B2:ho . B3:pl . . . k . B2:ho . F#3:pl . A2:ho .',
    'k . B2:ho . D3:pl . F#3:ho . k . B2:ho . A2:pl . C#3:ho .',
    'k . C#3:ho . C#2:re . . . k . C#3:ho . F#3:pl . B2:ho .',
    'k . C#3:ho . F3:pl . G#2:ho . k . C#3:ho . G#3:pl . F3:ho .',
  ];
  const LOBBY_BASS2 = [
    LOBBY_BASS[0], LOBBY_BASS[1], LOBBY_BASS[2], LOBBY_BASS[3],
    'k . G#2:ho . G#3:pl . . . k . G#2:ho . D3:pl . B2:ho .',
    'k . C#3:ho . F3:pl . G#2:ho . k . C#3:ho . B2:pl . G#2:ho .',
    'k . F#2:ho . F#3:pl . . . k . F#2:ho . C#3:pl . E3:ho .',
    'k . F#2:ho . A2:pl . C#3:ho . k . E3:ho . C#3:pl . G#2:ho .',
  ];
  const LOBBY_DRUMS = '. . hh%60 . . . hh%60 . cl . hh%60 . . . hh%60 hh%30';
  /** One bar of a held chord, struck on 1 and again softly on the "and" of 3. */
  const pad = (chord) => `${chord} . . . . . . . . . ${chord}%60 . . . . .`;
  const LOBBY_PATTERNS = {
    l1: { lead: augment(bars(...LEAD_A.slice(0, 2))), bass: bars(...LOBBY_BASS.slice(0, 4)),
      drums: bars(...repeat(LOBBY_DRUMS, 4)), counter: bars(pad('F#4+m9'), pad('F#4+m9'), pad('D4+maj7'), pad('D4+maj7')) },
    l2: { lead: augment(bars(...LEAD_A.slice(2, 4))), bass: bars(...LOBBY_BASS.slice(4)),
      drums: bars(...repeat(LOBBY_DRUMS, 3), '. . hh%60 . . . hh%60 . cl . hh%60 . cl%50 . cl%70 cl'), counter: bars(pad('B3+m9'), pad('B3+m9'), pad('C#4+sus4'), pad('C#4+7')) },
    l3: { lead: augment(bars(...LEAD_A2.slice(4, 6))), bass: bars(...LOBBY_BASS2.slice(0, 4)),
      drums: bars(...repeat(LOBBY_DRUMS, 4)), counter: bars(pad('F#4+m9'), pad('F#4+m9'), pad('D4+maj7'), pad('D4+maj7')) },
    l4: { lead: augment(bars(...LEAD_A2.slice(6))), bass: bars(...LOBBY_BASS2.slice(4)),
      drums: bars(...repeat(LOBBY_DRUMS, 3), '. . hh%60 . . . hh%60 . cl . hh%60 . . . cl%60 cl%80'), counter: bars(pad('G#3+m7b5'), pad('C#4+7'), pad('F#4+m9'), pad('F#4+m9')) },
  };

  // The sound design, on the 5.6 ms tick.
  const TABLES = {
    bite: { duty: [0.125, 0.25, 0.5, 0.25], volume: [1, 0.9, 0.75, 0.6], ticks: 4 },      // 67 ms of duty bite, then hold.
    lead: { duty: [0.125, 0.25, 0.375, 0.25], ticks: 3 },                                // A bright edge on each lead note.
    rat: { volume: [1, 0.25], ticks: 4, loop: 0 },                                       // A ratchet: the note again every 44 ms.
    blip: { transpose: [12, 0], ticks: 2 },                                              // 11 ms an octave up at the attack.
    drop: { pitch: [26, 19, 14, 10, 7, 5, 3, 2, 1, 0], volume: [1, 1, 0.95, 0.85, 0.7, 0.55, 0.4, 0.25, 0.12, 0], ticks: 2, kill: 16 },
    flick: { pan: [-0.6, 0.6, 0], ticks: 1 },                                            // Left, right, middle in 17 ms.
    swell: { volume: [0.1, 0.3, 0.55, 0.8, 1], ticks: 5 },                               // Grows over 140 ms after the kick.
    pluck: { volume: [1, 0.7, 0.45, 0.3, 0.2, 0.12, 0], ticks: 3 },
    zap: { pitch: [0, -9, -17, -24, -30, -34], volume: [1, 0.9, 0.7, 0.5, 0.3, 0], ticks: 2 },
  };
  // Single-cycle bass waves: little fundamental, strong harmonics in 150-800 Hz.
  const GRIT = { base: 'saw', filter: 'bandpass', cutoff: [0.75, 0.62], resonance: 0.55, drive: [0.95, 0.75], frames: 6, time: 0.05 };
  const HOLLOW = { base: 'saw', filter: 'bandpass', cutoff: 0.42, resonance: 0.85, frames: 1 };
  const PLUCK = { base: 'square', filter: 'lowpass', cutoff: [0.95, 0.2], resonance: 0.7, drive: 0.5, frames: 16, time: 0.1 };
  const REED = { base: 'saw', filter: 'highpass', cutoff: 0.3, resonance: 0.6, drive: 0.4, frames: 1 };
  const DRUMS = {
    k: { wave: 'triangle', note: 'A2', volume: 0.65, table: 'drop', release: 0.005, with: 'click' },
    click: { wave: 'noise', note: 'C8', volume: 0.5, envelope: [[1, 0.001], [0, 0.025]] },
    cl: { wave: 'noise', note: 'A6', volume: 0.85, table: 'flick', envelope: [[1, 0.001], [0.35, 0.02], [0, 0.16]] },
    hh: { wave: 'noise', note: 'C8', volume: 0.45, envelope: [[1, 0.001], [0, 0.028]] },
    oh: { wave: 'noise', note: 'C8', volume: 0.35, envelope: [[1, 0.001], [0.4, 0.02], [0, 0.09]] },
    zp: { wave: 'triangle', note: 'C6', volume: 0.6, table: 'zap', release: 0.01 },
  };
  const BASS_VOICES = {
    gr: { wave: 'synth', volume: 0.8, decay: 0.15, sustain: 0.75, release: 0.01, glide: 0.06, synth: GRIT },
    ho: { wave: 'synth', volume: 0.85, decay: 0.1, sustain: 0.6, release: 0.01, glide: 0.06, synth: HOLLOW },
    pl: { wave: 'synth', volume: 0.8, decay: 0.12, sustain: 0, release: 0.01, synth: PLUCK },
    re: { wave: 'synth', volume: 0.7, decay: 0.12, sustain: 0.7, release: 0.01, glide: 0.08, synth: REED },
    sw: { wave: 'synth', volume: 0.8, table: 'swell', release: 0.02, synth: GRIT },
  };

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
      // A (8, the hook leads) A' (8) B (8, the bass leads) C (8, the bridge and the peak)
      // D (8, the breakdown: bass and kick, then a bar of silence) E (8, the hook over a new bass).
      main: {
        tempo: 156,
        trim: -1,
        tables: TABLES,
        instruments: {
          lead: { wave: 'pulse25', table: 'lead', decay: 0.2, sustain: 0.7, release: 0.04, glide: 0.04, vibrato: [0.15, 6], vibratoDelay: 0.2 },
          pb: { wave: 'pulse12', volume: 0.5, table: 'bite', release: 0.01, glide: 0.05 },
          st: { wave: 'pulse12', volume: 0.75, table: 'pluck', arpRate: 50, release: 0.01 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'gr', role: 'bass' },
          pulse: { instrument: 'pb', role: 'bass', choke: { by: 'bass', instrument: 'k' } },
          drums: { role: 'drums' },
          counter: { instrument: 'st', role: 'harmony', layer: 1, pan: -0.3 },
          echo: { instrument: 'st', role: 'harmony', layer: 2, pan: 0.3, echo: { from: 'lead', rows: 3, volume: 0.5 } },
        },
        patterns: MAIN_PATTERNS,
        order: ['intro', 'a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'c1', 'c2', 'd1', 'd2', 'e1', 'e2'],
        loop: 1,
      },
      // The lobby: the hook and its close at half speed, 16 bars (24.6 s).
      lobby: {
        tempo: 156,
        trim: 2,
        tables: TABLES,
        instruments: {
          lead: { wave: 'pulse50', volume: 0.9, attack: 0.01, decay: 0.4, sustain: 0.55, release: 0.08, glide: 0.04, vibrato: [0.15, 5], vibratoDelay: 0.25 },
          st: { wave: 'pulse12', volume: 0.3, arpRate: 20, decay: 0.6, sustain: 0.3, release: 0.05 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'gr', role: 'bass' },
          drums: { role: 'drums' },
          counter: { instrument: 'st', role: 'harmony' },
        },
        patterns: LOBBY_PATTERNS,
        order: ['l1', 'l2', 'l3', 'l4'],
        loop: 0,
      },
      // The count before the run: the hook's neighbor figure on the three beats, the bass climbing to the start.
      countin: {
        tempo: 156,
        trim: 2.5,
        tables: TABLES,
        instruments: {
          lead: { wave: 'pulse25', table: 'lead', decay: 0.15, sustain: 0.7, release: 0.03 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'gr', role: 'bass' },
          drums: { role: 'drums' },
        },
        patterns: { count: {
          lead: 'A5 . . - G#5 . . - A5 . . .',
          bass: 'k . . F#3:ho=1 . . . E3:ho=1 . . E3:pl G#3:ho=1',
          drums: '. . hh . . . hh . cl cl,cl cl,cl cl,cl',
        } },
        order: ['count'],
        loop: null,
      },
      // A win or a new best: the hook in F# major, its fall turned into a leap up to a held F#.
      win: {
        tempo: 156,
        trim: -1,
        tables: TABLES,
        instruments: {
          lead: { wave: 'pulse25', table: 'lead', decay: 0.3, sustain: 0.6, release: 0.1, glide: 0.04, vibrato: [0.2, 6], vibratoDelay: 0.15 },
          st: { wave: 'pulse12', volume: 0.4, arpRate: 40, decay: 0.4, sustain: 0.4, release: 0.1 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'gr', role: 'bass' },
          drums: { role: 'drums' },
          counter: { instrument: 'st', role: 'harmony' },
        },
        patterns: { fanfare: {
          lead: bars('A#5 . . G#5 . . A#5 . C#6 . B5 . F#6 . . .', 'F5 . G#5 . B5 . C#6,D#6,F6 . F#6* . . . . . . -'),
          bass: bars('k F#2 . F#3:ho k F#2 A#2:pl C#3:ho k B2 . B3:ho k B2 D#3:pl F#3:ho', 'k C#3 . C#2:re k C#3 F3:pl G#3:ho k F#2 F#3:ho . . . . -'),
          drums: bars('. . hh . cl . hh . . . hh . cl . hh hh', '. . hh . cl . cl,cl cl,cl cl . . . . . . .'),
          counter: bars('F#4+maj7 . . . . . . . B3+maj7 . . . . . . .', 'C#4+7 . . . . . . . F#4+maj7 . . . . . . -'),
        } },
        order: ['fanfare'],
        loop: null,
      },
      // The end of a run with no win: the hook as it is, then its answer falls to a low F#, soft.
      over: {
        tempo: 156,
        trim: 0,
        tables: TABLES,
        instruments: {
          lead: { wave: 'pulse50', attack: 0.01, decay: 0.4, sustain: 0.5, release: 0.15, glide: 0.05, vibrato: [0.15, 5], vibratoDelay: 0.2 },
          ...BASS_VOICES,
          ...DRUMS,
        },
        channels: {
          lead: { instrument: 'lead', role: 'lead' },
          bass: { instrument: 'gr', role: 'bass' },
          drums: { role: 'drums' },
        },
        patterns: { fall: {
          lead: bars('A5 . . G#5 . . A5 . C#6 . B5 . E5 . . .', 'D5 . . C#5 . . B4 . A4 . . . F#4* . . -'),
          bass: bars('k D3:ho . . . D2:re . . k D3:ho . . C#3:ho . . .', 'k B2:ho . . . . . . k F#2:ho . . . . . -'),
          drums: bars('. . . . cl . . . . . . . cl . . .', '. . . . cl . . . . . . . - . . .'),
        } },
        order: ['fall'],
        loop: null,
      },
    },
  });
})();
