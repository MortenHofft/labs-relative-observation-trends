// Two-handle range slider built from two stacked <input type="range">.
// Handles overlap correctly (clamps and z-order swap), and emits change
// events with the active min/max year.

export function createYearSlider({ root, label, onChange }) {
    const start = root.querySelector('#yearStart');
    const end   = root.querySelector('#yearEnd');

    const min = parseInt(start.min, 10);
    const max = parseInt(start.max, 10);

    function clamp() {
        let s = parseInt(start.value, 10);
        let e = parseInt(end.value, 10);
        if (s > e) {
            // Whichever the user just dragged stays put; nudge the other one.
            if (document.activeElement === start) e = s;
            else                                  s = e;
        }
        s = Math.max(min, Math.min(max, s));
        e = Math.max(min, Math.min(max, e));
        start.value = s;
        end.value   = e;
        return [s, e];
    }

    function update(emit) {
        const [s, e] = clamp();
        label.textContent = `${s} – ${e}`;
        // raise the handle currently being dragged so it sits on top
        if (document.activeElement === start) { start.style.zIndex = 2; end.style.zIndex = 1; }
        else                                  { start.style.zIndex = 1; end.style.zIndex = 2; }
        if (emit && onChange) onChange(s, e);
    }

    start.addEventListener('input',  () => update(false));
    end.addEventListener('input',    () => update(false));
    start.addEventListener('change', () => update(true));
    end.addEventListener('change',   () => update(true));

    update(false);

    return {
        get values() { return [parseInt(start.value, 10), parseInt(end.value, 10)]; },
        setRange(s, e) { start.value = s; end.value = e; update(false); }
    };
}
