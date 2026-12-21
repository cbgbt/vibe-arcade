// stages.js: the two stages of Kiro Bros as data. The game reads solids (a
// body cannot enter them), platforms (a body lands on top from above and
// passes from below and the side), ledges (the corners a fighter can hang
// from), spawn points and the blast zones: leaving them is a KO.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});

  const BLAST = { left: -50, right: 370, top: -70, bottom: 215 };

  const STAGES = [
    {
      id: 'editor',
      name: 'The Editor',
      blast: BLAST,
      solids: [{ x0: 70, x1: 250, y0: 128, y1: 152 }],
      platforms: [
        { x0: 88, x1: 138, y: 96, label: 'requirements.md' },
        { x0: 182, x1: 232, y: 96, label: 'design.md' },
        { x0: 135, x1: 185, y: 66, label: 'tasks.md' },
      ],
      ledges: [{ x: 70, y: 128, side: -1 }, { x: 250, y: 128, side: 1 }],
      spawns: [{ x: 104, y: 128 }, { x: 216, y: 128 }],
      respawn: { x: 160, y: 38, width: 34 },
    },
    {
      id: 'terminal',
      name: 'The Terminal',
      blast: BLAST,
      solids: [{ x0: 90, x1: 230, y0: 128, y1: 152 }],
      platforms: [],
      ledges: [{ x: 90, y: 128, side: -1 }, { x: 230, y: 128, side: 1 }],
      spawns: [{ x: 116, y: 128 }, { x: 204, y: 128 }],
      respawn: { x: 160, y: 38, width: 34 },
    },
  ];

  KB.STAGES = STAGES;
})();
