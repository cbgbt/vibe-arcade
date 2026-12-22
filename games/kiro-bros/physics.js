// physics.js: the numbers and formulas of Kiro Bros fights. No page needed.
//
// All motion is in game pixels and fixed steps of 1/60 s ("frames"). The feel
// follows the platform fighters of its kind: a fast fall after the peak of a
// jump, a short hop for a tapped jump, one double jump, and damage that makes
// a hit send the target farther. The knockback formula is the community's
// description of how Melee scales it (percent, damage, weight, growth, base),
// with its two outputs (launch speed, hitstun) scaled to a 320 x 180 screen.
(() => {
  const KB = (globalThis.KB = globalThis.KB || {});

  const PHYS = Object.freeze({
    JUMPSQUAT: 3,             // Frames between the jump button and the take-off; releasing in them gives a short hop.
    SHORT_HOP_RATIO: 0.66,    // Part of the full jump speed of a short hop.
    HOP_WINDOW: 9,            // Frames after take-off in which letting go of jump cuts the rise.
    GROUND_FRICTION: 0.16,    // px/frame^2 taken from the speed of a body that is on the ground and not pushing.
    AIR_FRICTION: 0.02,       // px/frame^2 of drag on the sideways speed in the air when not pushing.
    RUN_FRAMES: 6,            // Frames a direction is held before a walk becomes a run.
    LAUNCH_SCALE: 0.03,      // px/frame of launch speed for each point of knockback (0.03 in Melee units, shrunk to this screen).
    KB_GROWTH: 1.5,           // Multiplier on the part of knockback that comes from percent; the knockback at 0 % does not change.
    LAUNCH_DECAY: 0.03,       // px/frame^2 that a launched body loses in speed.
    HITSTUN_RATIO: 0.4,       // Frames of hitstun for each point of knockback.
    TUMBLE_SPEED: 2.2,        // A launch faster than this bounces on the ground instead of sticking to it.
    DI_MAX: 0.3,              // Radians that the stick at a right angle turns a launch.
    SHIELD_MAX: 60,
    SHIELD_DRAIN: 0.28,       // Per frame while held.
    SHIELD_REGEN: 0.12,
    SHIELD_HIT_RATIO: 1.3,    // Shield points lost for each point of damage blocked.
    SHIELD_BREAK_STUN: 170,
    HITLAG_MAX: 12,
    LEDGE_REACH_X: 14,
    LEDGE_REACH_UP: 8,
    LEDGE_REACH_DOWN: 26,
    LEDGE_HANG_MAX: 280,
    LEDGE_COOLDOWN: 30,
    RESPAWN_DELAY: 80,
    RESPAWN_INVULN: 190,
    RESPAWN_PLATFORM_FRAMES: 260,
    WIDTH: 10,                // Hurtbox of a fighter: centered on x, feet on y.
    HEIGHT: 18,
  });

  /**
   * Return the knockback of a hit. `percent` is the target's damage after the
   * hit, `damage` the hit's own damage, `weight` the target's weight (100 is
   * average), `growth` how much the percent adds (100 is normal) and `base`
   * what the hit sends at 0 %.
   */
  function knockback(percent, damage, weight, growth, base) {
    const scaled = ((percent / 10 + (percent * damage) / 20) * (200 / (weight + 100)) * 1.4 * PHYS.KB_GROWTH + 18) * (growth / 100);
    return scaled + base;
  }

  /** Return the launch speed in px/frame of a knockback value. */
  function launchSpeed(kb) {
    return kb * PHYS.LAUNCH_SCALE;
  }

  /** Return the frames of hitstun of a knockback value. */
  function hitstunFrames(kb) {
    return Math.floor(kb * PHYS.HITSTUN_RATIO);
  }

  /** Return the frames that the world stops on a hit of `damage`. */
  function hitlagFrames(damage) {
    return Math.min(PHYS.HITLAG_MAX, 3 + Math.floor(damage / 3));
  }

  /** Return true when the circle (cx, cy, r) overlaps the rectangle (x0, y0)-(x1, y1). */
  function circleHitsRect(cx, cy, r, x0, y0, x1, y1) {
    const nx = Math.max(x0, Math.min(cx, x1));
    const ny = Math.max(y0, Math.min(cy, y1));
    return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
  }

  Object.assign(KB, { PHYS, knockback, launchSpeed, hitstunFrames, hitlagFrames, circleHitsRect });
})();
