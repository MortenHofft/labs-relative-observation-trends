// Lightweight typeahead bound to a wrapper element with input + ul.
import { suggestSpecies } from './api.js';

export function createTaxonSearch({ root, onSelect }) {
    const input = root.querySelector('input');
    const list  = root.querySelector('.suggest__list');

    let items = [];
    let activeIndex = -1;
    let inflight = null;
    let debounceTimer = null;

    function render() {
        if (!items.length) {
            list.hidden = true;
            list.innerHTML = '';
            return;
        }
        list.hidden = false;
        list.innerHTML = items.map((it, i) => {
            const sci = escapeHTML(it.scientificName || it.canonicalName || '(unnamed)');
            const meta = [it.rank, it.status].filter(Boolean).map(escapeHTML).join(' · ');
            const cls = i === activeIndex ? 'is-active' : '';
            return `<li role="option" data-index="${i}" class="${cls}">
                        <span class="sci">${sci}</span>
                        ${meta ? `<span class="meta">${meta}</span>` : ''}
                    </li>`;
        }).join('');
    }

    function pick(index) {
        const item = items[index];
        if (!item) return;
        input.value = item.scientificName || item.canonicalName || '';
        items = [];
        activeIndex = -1;
        render();
        onSelect(item);
    }

    input.addEventListener('input', () => {
        const q = input.value.trim();
        if (debounceTimer) clearTimeout(debounceTimer);
        if (inflight) inflight.abort();
        if (q.length < 2) {
            items = [];
            render();
            return;
        }
        debounceTimer = setTimeout(async () => {
            const ctrl = new AbortController();
            inflight = ctrl;
            try {
                const results = await suggestSpecies(q, ctrl.signal);
                items = Array.isArray(results) ? results : [];
                activeIndex = items.length ? 0 : -1;
                render();
            } catch (err) {
                if (err.name !== 'AbortError') console.warn(err);
            }
        }, 200);
    });

    input.addEventListener('keydown', (e) => {
        if (list.hidden) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); activeIndex = (activeIndex + 1) % items.length; render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); activeIndex = (activeIndex - 1 + items.length) % items.length; render(); }
        else if (e.key === 'Enter')   { e.preventDefault(); pick(activeIndex); }
        else if (e.key === 'Escape')  { items = []; render(); }
    });

    list.addEventListener('mousedown', (e) => {
        const li = e.target.closest('li[data-index]');
        if (!li) return;
        e.preventDefault(); // keep input focus
        pick(parseInt(li.dataset.index, 10));
    });

    document.addEventListener('click', (e) => {
        if (!root.contains(e.target)) {
            items = [];
            render();
        }
    });

    return {
        clear() { input.value = ''; items = []; render(); },
        focus() { input.focus(); }
    };
}

function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}
