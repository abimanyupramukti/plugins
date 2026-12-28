const REHEARSAL_STEP = 0.5;
const REHEARSAL_SECONDS = 12;
const BROKEN_NUMBER = /NaN|undefined|Infinity/;

function rehearsalNode(parts) {
  return {
    ownerDocument: { createElementNS: () => rehearsalNode(parts) },
    classList: { toggle() {} },
    setAttribute(name, value) {
      if (name === "data-part") {
        parts.add(value);
      } else if (BROKEN_NUMBER.test(value)) {
        throw new Error(`it draws with a broken number: ${name}="${value.slice(0, 60)}"`);
      }
    },
    append() {},
    replaceChildren() {},
  };
}

function checkReads(values, mode, time, reads) {
  if (!Array.isArray(values) || values.length !== reads) {
    throw new Error(`paint returns ${Array.isArray(values) ? values.length : "no"} values in "${mode}", but reads: names ${reads}`);
  }
  if (values.some((value) => BROKEN_NUMBER.test(String(value)))) {
    throw new Error(`paint returns a broken value in "${mode}" at ${time} s: ${values.join(", ")}`);
  }
}

function rehearsalTimes(length) {
  const times = [];
  for (let time = 0; time <= Math.min(length, REHEARSAL_SECONDS); time += REHEARSAL_STEP) {
    times.push(time);
  }
  return Number.isFinite(length) ? [...times, length] : times;
}

function rehearseModes(loadScene, modes, reads) {
  const scene = loadScene();
  if (typeof scene?.draw !== "function" || typeof scene.paint !== "function") {
    throw new Error("it is not an object with draw(kit) and paint(kit, time, mode)");
  }
  const parts = new Set();
  const kit = createSimKit(rehearsalNode(parts));
  scene.draw(kit);
  const lengths = modes.map((mode) => {
    const length = scene.length?.(mode) ?? Infinity;
    if (!(length > 0)) {
      throw new Error(`length returns ${length} in "${mode}"; it is a number of seconds above 0`);
    }
    rehearsalTimes(length).forEach((time) => checkReads(scene.paint(kit, time, mode), mode, time, reads));
    return [mode, length];
  });
  return { parts: [...parts], lengths };
}

function rehearse(loadScene, modes, reads) {
  try {
    return JSON.stringify(rehearseModes(loadScene, modes, reads));
  } catch (error) {
    return JSON.stringify({ error: error.message });
  }
}
