// sprites.js: the pixel art of Bug Bash, as rows of letters for Kit.sprite().
//
// The ships are Ghosty (Player 1), copied from games/kiro-bros/sprites.js (a
// game folder must work alone), and Kiro in black (Player 2), drawn from the
// Kiro icon; their outline takes the color of the player. The three ranks of bugs are drawn for this
// game. All art here is original.
(() => {
  const BB = (globalThis.BugBash = globalThis.BugBash || {});

  const SHIPS = [
    {
      name: 'GHOSTY',
      rows: [
        '....OOOOOO....',
        '..OOWWWWWWOO..',
        '.OWWWWWWWWWWO.',
        '.OWWWWWWWWWWO.',
        'OWWWEEWWEEWWWO',
        'OWWWEEWWEEWWWO',
        'OWWWEEWWEEWWWO',
        'OWWWWWWWWWWWWO',
        'OWWWWPPPPWWWWO',
        'OWWWWWWWWWWWWO',
        'OSWWWWWWWWWWSO',
        'OSSWWWWWWWWSSO',
        'OSSSWWWWWWSSSO',
        'OWSSWWWWWWSSWO',
        'OWWSWWWWWWSWWO',
        'OWW.OWWWWO.WWO',
        '.OO..OOOOO.OO.',
      ],
      palette: { O: '#5b2bc4', W: '#f2ecff', S: '#cdbcf7', E: '#1a1030', P: '#ff8fd0' },
    },
    {
      // Player 2: the Kiro ghost of the Kiro icon (kiro-extension's kiro-icon.png, its white shape sampled
      // to 12 x 15 inside the outline), in black: the round head to the right, the back sloping down and out
      // to the left into a swept tail, soft uneven lobes at the bottom, two tall eyes close together. Its outline takes Player 2's yellow, so the black body stands out on the dark field.
      name: 'KIRO',
      rows: [
        '......OOOO....',
        '.....OBBBBOO..',
        '....OBBBBBBBO.',
        '...OBBBBBBBBO.',
        '...OBBBBBBBBBO',
        '..OBBBBBBBBBBO',
        '..OBBBBEEBEEBO',
        '..OBBBBEEBEEBO',
        '.OBBBBBEEBEEBO',
        '.OBBBBBBBBBBBO',
        'OBBBBBBBBBBBBO',
        'OBBBBBBBBBBBBO',
        '.OOBBBBBBBBBBO',
        '...OBBBBBBBBBO',
        '...OBBBBBBBBO.',
        '...OBBOBBOBO..',
        '....OO.OO.O...',
      ],
      palette: { O: '#5b2bc4', B: '#1d1930', E: '#f2ecff' },
    },
  ];

  // A hijacked ship: the same shape in the colors of an alarm.
  const HIJACKED = { O: '#ff3b5c', W: '#ffc2cc', S: '#ff8fa3', E: '#3a0010', P: '#ffe066', T: '#ff8fa3', V: '#3a0010', D: '#ff5c7a', H: '#ffe0e6', B: '#ff8fa3' };

  // The bugs face up. Two frames each: the wings or legs move.
  const BUGS = {
    // The small bugs: syntax bugs, a green beetle.
    bug: {
      name: 'SYNTAX BUG',
      frames: [
        ['.a.....a.', '..a...a..', '..bbbbb..', '.bcbbbcb.', 'bbbdbdbbb', 'b.bbbbb.b', '..b...b..', '.b.....b.'],
        ['..a...a..', '..a...a..', '..bbbbb..', '.bcbbbcb.', '.bbdbdbb.', 'bbbbbbbbb', '.b.b.b.b.', 'b.......b'],
      ],
      palette: { a: '#b9ff6b', b: '#46d16a', c: '#0d2a14', d: '#1f8a45' },
    },
    // The middle rank: race conditions, a moth with two pairs of wings out of step.
    moth: {
      name: 'RACE CONDITION',
      frames: [
        ['r...a.a...r', 'rr..aaa..rr', 'rrr.bbb.rrr', 'rrrrbcbrrrr', '.rrsbbbsrr.', '..rsbbbsr..', '...r.b.r...', '.....b.....'],
        ['....a.a....', '.r..aaa..r.', '.rr.bbb.rr.', 'rrrrbcbrrrr', 'rrrsbbbsrrr', '.rr.bbb.rr.', '....b.b....', '...........'],
      ],
      palette: { a: '#ffd86b', b: '#ffe9b0', c: '#5a1020', r: '#ff4f6d', s: '#ffb0bd' },
    },
    // The top rank: hallucinations, a big eye that sees what is not there. It takes two hits.
    boss: {
      name: 'HALLUCINATION',
      frames: [
        ['..a.......a..', '...a.....a...', '..ppppppppp..', '.ppwwwwwwwpp.', 'ppwwwkkkwwwpp', 'ppwwwkkkwwwpp', '.ppwwwwwwwpp.', 'p.ppppppppp.p', 'p.p.p...p.p.p', '..p.......p..'],
        ['..a.......a..', '...a.....a...', '..ppppppppp..', '.ppwwwwwwwpp.', 'ppwwkkkwwwwpp', 'ppwwkkkwwwwpp', '.ppwwwwwwwpp.', '..ppppppppp..', '.p.p.p.p.p.p.', 'p...........p'],
      ],
      palette: { a: '#ff8fd0', p: '#a36bff', w: '#f2ecff', k: '#ff3fa0' },
      // After the first hit: the colors of a glitch.
      hurt: { a: '#7af2ff', p: '#2fb8d1', w: '#e0fbff', k: '#ffcf3f' },
    },
  };

  // Half-size ghosts (7 x 8) for the subagents: Player 1's white one and Player 2's black one, in the
  // same Kiro shape. O takes the player's color, as on the ships.
  const SUBAGENT_ROWS = [
    '..OOOO.',
    '.OWWWWO',
    'OWWEWEO',
    'OWWEWEO',
    'OWWWWWO',
    'OWWWWWO',
    'OWWWWWO',
    '.OO.OO.',
  ];
  const SUBAGENTS = [
    { name: 'GHOSTY', rows: SUBAGENT_ROWS, palette: { O: '#5b2bc4', W: '#f2ecff', E: '#1a1030' } },
    // Player 2's in the shape of its ship: the head to the right, the tail out to the lower left.
    { name: 'KIRO', rows: ['...OOO.', '..OBBBO', '.OBEBEO', 'OBBEBEO', 'OBBBBBO', 'OBBBBO.', '.OBBBO.', '..O.O..'], palette: { O: '#5b2bc4', B: '#1d1930', E: '#f2ecff' } },
  ];

  BB.ART = { SHIPS, HIJACKED, BUGS, SUBAGENTS };
})();
