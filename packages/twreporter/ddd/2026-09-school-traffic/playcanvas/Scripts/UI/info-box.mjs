import { Script } from 'playcanvas';
import { renderCsvEmphasis } from './dialog.mjs';

/**
 * Shows CSV title, inspection item, content and laws on tip:open; hides on tip:close.
 * (layout in ui.html / ui.css).
 */
class InfoBox extends Script {
    static scriptName = 'infoBox';

    initialize() {
        const catalog = this.entity.script.csvContent;
        if (!catalog) throw new Error('InfoBox: add csvContent to the UI entity.');
        const panel = document.getElementById('info-box');
        const name = document.getElementById('info-name');
        const tag = document.getElementById('info-tag');
        const content = document.getElementById('info-content');
        const source = document.getElementById('info-source');
        const close = document.getElementById('info-close');
        if (!panel || !name || !tag || !content || !source || !close) {
            throw new Error('InfoBox: One or more required elements not found. Put the ui script before infoBox.');
        }

        const handlers = {
            'tip:open': (zone) => {
                const z = zone.script.zone;
                const data = catalog.infoFor(z);
                if (!data?.infoContent?.trim()) {
                    panel.classList.add('hidden');
                    return;
                }
                renderCsvEmphasis(name, data.infoName);
                tag.textContent = data.inspectItemSequence;
                renderCsvEmphasis(content, data.infoContent);
                source.replaceChildren(...['law-1', 'law-2', 'law-3']
                    .filter(key => data[key].trim())
                    .map(key => {
                        const line = document.createElement('p');
                        renderCsvEmphasis(line, data[key]);
                        return line;
                    }));
                panel.classList.remove('hidden');
            },
            'tip:close': () => {
                panel.classList.add('hidden');
            }
        };

        const onClose = () => this.app.fire('tip:close');
        close.addEventListener('click', onClose);

        for (const name in handlers) {
            this.app.on(name, handlers[name]);
        }
        this.on('destroy', () => {
            close.removeEventListener('click', onClose);
            for (const name in handlers) {
                this.app.off(name, handlers[name]);
            }
        });
    }
}

export { InfoBox };
