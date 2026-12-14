const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const suite = source.slice(source.indexOf('        function prepareDocumentImages('), source.indexOf('        function initColResize('));

function setup(images) {
    let next, deadline, cleared = false;
    const context = {
        setTimeout(fn, ms) { next = fn; deadline = ms; return 1; },
        clearTimeout() { cleared = true; }
    };
    const prepare = vm.runInNewContext(suite + '\nprepareDocumentImages;', context);
    return { result: prepare({ querySelectorAll: () => images }), expire: () => next(), deadline: () => deadline, cleared: () => cleared };
}

function photo(complete, naturalWidth) {
    const el = new EventTarget();
    Object.assign(el, {
        complete, naturalWidth, loading: 'lazy', alt: '',
        style: { cssText: 'max-width:70px' },
        ownerDocument: { createElement: () => ({ style: { setProperty() {} }, dataset: {} }) },
        replaceWith(placeholder) { this.placeholder = placeholder; }
    });
    return el;
}

test('output loads deferred photos and completes without the timeout when they arrive', async () => {
    const early = photo(true, 70);
    const late = photo(false, 0);
    const run = setup([early, late]);
    assert.equal(late.loading, 'eager');
    assert.equal(late.decoding, 'sync');
    assert.equal(run.cleared(), false);
    Object.assign(late, { complete: true, naturalWidth: 70 });
    late.dispatchEvent(new Event('load'));
    assert.equal(await run.result, 0);
    assert.equal(run.cleared(), true);
    assert.equal(late.placeholder, undefined);
});

test('stalled and failed images are replaced without changing the loaded ones', async () => {
    const loaded = photo(true, 70);
    const stalled = photo(false, 0);
    const failed = photo(false, 0);
    const run = setup([loaded, stalled, failed]);
    failed.complete = true;
    failed.dispatchEvent(new Event('error'));
    assert.equal(run.deadline(), 7000);
    run.expire();
    assert.equal(await run.result, 2);
    assert.equal(stalled.placeholder.textContent, 'Photo unavailable');
    assert.equal(failed.placeholder.textContent, 'Photo unavailable');
    assert.equal(loaded.placeholder, undefined);
});

test('both output paths use eager copies and the live document can still defer images', () => {
    assert.match(suite, /const missingPhotos = await prepareDocumentImages\(exportPaper\)/);
    assert.match(suite, /prepareDocumentImages\(printWindow\.document\.body\)[\s\S]*printWindow\.print\(\)/);
    assert.match(source, /const imgColHtml = directImg \? `<img loading="lazy"/);
    assert.equal((suite.match(/printWindow\.print\(\)/g) || []).length, 1);
});
