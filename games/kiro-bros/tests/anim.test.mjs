// Tests of the move animation (moves-anim.js): the limb is on the hitbox when the hit is active.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadKB } from './load.mjs';

const KB = loadKB();

function fighterAt(char, name, mt, face = 1) {
  const move = char.moves[name];
  return { char, move, moveName: name, mt, face, state: 'attack' };
}

test('every move with a row puts its limb on the hit circle on the first active frame', () => {
  let checked = 0;
  KB.ROSTER.forEach((char) => {
    Object.keys(char.moves).forEach((name) => {
      const f = fighterAt(char, name, 0);
      const row = KB.anim.rowOf(f);
      if (!row || row.spinLimbs) return;
      const hits = row.virt || char.moves[name].hits;
      hits.forEach((h, i) => {
        [1, -1].forEach((face) => {
          const p = KB.anim.pose({ ...f, face, mt: h.from });
          const limb = p.limbs[i];
          assert.ok(Math.hypot(limb.tx - face * h.x, limb.ty - h.y) < 0.5, `${char.id} ${name} hit ${i} face ${face}`);
          checked += 1;
        });
      });
    });
  });
  assert.ok(checked > 40, `${checked}`);
});

test('every move of every fighter has a body animation', () => {
  KB.ROSTER.forEach((char) => {
    Object.keys(char.moves).forEach((name) => {
      assert.ok(KB.anim.rowOf(fighterAt(char, name, 0)), `${char.id} ${name}`);
    });
  });
});

test('the body starts and ends neutral and the limb is hidden at the end', () => {
  KB.ROSTER.forEach((char) => {
    Object.keys(char.moves).forEach((name) => {
      const m = char.moves[name];
      const p = KB.anim.pose(fighterAt(char, name, m.len));
      assert.ok(Math.abs(p.body.sx - 1) < 0.05 && Math.abs(p.body.sy - 1) < 0.05, `${char.id} ${name}`);
      p.limbs.forEach((l) => assert.ok(Math.hypot(l.tx - l.ox, l.ty - l.oy) < 4 || l.ext < 0.3, `${char.id} ${name} limb stays out`));
    });
  });
});

test('every move has a name and every prop it names can be drawn', () => {
  KB.ROSTER.forEach((char) => {
    Object.keys(char.moves).forEach((name) => {
      assert.ok(char.moveNames[name], `${char.id} ${name} has a name`);
      const row = KB.anim.rowOf(fighterAt(char, name, 0));
      if (row.prop) assert.ok(KB.props.ICONS[row.prop] || KB.props.DYNAMIC[row.prop], `${char.id} ${name} prop ${row.prop}`);
    });
  });
});

test('no two normal moves of a fighter share a prop and word', () => {
  KB.ROSTER.forEach((char) => {
    const seen = new Map();
    ['jab', 'ftilt', 'utilt', 'dtilt', 'dash', 'fsmash', 'usmash', 'dsmash', 'nair', 'fair', 'bair', 'uair', 'dair'].forEach((name) => {
      const row = KB.anim.rowOf(fighterAt(char, name, 0));
      const key = `${row.prop || ''}/${row.text || ''}/${row.pscale || ''}`;
      assert.ok(key !== '//', `${char.id} ${name} has no prop or word`);
      assert.ok(!seen.has(key), `${char.id} ${name} repeats ${seen.get(key)}`);
      seen.set(key, name);
    });
  });
});
