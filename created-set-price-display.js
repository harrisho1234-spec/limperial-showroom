/*
 * L'Imperial Showroom — Created Set Price Display
 * Version: 1.0.0
 *
 * Purpose:
 *   Display Created Set prices in the same two-line format as discounted
 *   individual products:
 *     $890  (ACTUAL PRICE)   <-- crossed out
 *     PRICE
 *     $703.10
 *
 * This file changes presentation only. It does not calculate discounts or
 * change product, cart, quotation, inventory, or Google Sheets data.
 *
 * Installation:
 *   Add this file to the repository root and load it from index.html with:
 *   <script src="./created-set-price-display.js" defer></script>
 */
(function createdSetPriceDisplay() {
    'use strict';

    const GRID_ID = 'product-grid';
    const GENERATED_LABEL = 'data-cspd-label';
    const GENERATED_ACTUAL = 'data-cspd-actual';
    const GENERATED_OFFER = 'data-cspd-offer';

    /** Return true only for a catalog card whose class/brand badge is "Set". */
    function isCreatedSetCard(card) {
        if (!card) return false;

        return Array.from(card.querySelectorAll('span')).some((span) => {
            return span.textContent.trim() === 'Set';
        });
    }

    function makeSpan(className, text, marker) {
        const span = document.createElement('span');
        span.className = className;
        span.textContent = text;
        if (marker) span.setAttribute(marker, '');
        return span;
    }

    /**
     * Restyle the existing values in a Created Set card.
     * The original and discounted amounts are supplied by the showroom itself;
     * this script deliberately does not read or recalculate spreadsheet values.
     */
    function restyleSetPrice(priceBox) {
        const offerElement = priceBox.querySelector('span.font-serif');
        if (!offerElement) return;

        const actualElement = priceBox.querySelector('span.line-through');
        const actualPrice = actualElement ? actualElement.textContent.trim() : '';
        const offerPrice = offerElement.textContent.trim();
        if (!offerPrice) return;

        // Avoid rewriting an already-correct price box. If the showroom updates
        // either amount later, the stored values differ and this will refresh it.
        if (
            priceBox.dataset.cspdOfferPrice === offerPrice &&
            priceBox.dataset.cspdActualPrice === actualPrice
        ) {
            return;
        }

        const hasDiscount = actualPrice !== '';
        const content = document.createElement('div');
        content.className = 'flex flex-col';

        if (hasDiscount) {
            const actualRow = document.createElement('div');
            actualRow.className = 'flex items-center space-x-1.5 sm:justify-end justify-start';
            actualRow.append(
                makeSpan(
                    'text-[9px] sm:text-xs text-luxury-muted line-through',
                    actualPrice,
                    GENERATED_ACTUAL
                ),
                makeSpan(
                    'text-[7px] sm:text-[9px] uppercase tracking-wider text-luxury-muted font-bold',
                    '(ACTUAL PRICE)'
                )
            );
            content.appendChild(actualRow);
        }

        const offerRow = document.createElement('div');
        offerRow.className = 'flex flex-col mt-0.5 sm:items-end items-start leading-none';
        offerRow.append(
            makeSpan(
                `text-[7px] sm:text-[9px] uppercase tracking-wider ${hasDiscount ? 'text-amber-500' : 'text-luxury-muted'} font-bold`,
                'Price',
                GENERATED_LABEL
            ),
            makeSpan(
                `text-sm sm:text-xl font-serif ${hasDiscount ? 'text-amber-500' : 'text-luxury-gold'} font-bold`,
                offerPrice,
                GENERATED_OFFER
            )
        );
        content.appendChild(offerRow);

        priceBox.replaceChildren(content);
        priceBox.dataset.cspdActualPrice = actualPrice;
        priceBox.dataset.cspdOfferPrice = offerPrice;
    }

    function updateCreatedSetCards(grid) {
        if (!grid) return;

        // Catalog cards are direct children of #product-grid in both grid and
        // list layouts. Price markup is shared by those two layouts.
        grid.querySelectorAll('.showroom-sales-price').forEach((priceBox) => {
            const card = priceBox.closest(`#${GRID_ID} > div`);
            if (!card || !isCreatedSetCard(card)) return;
            restyleSetPrice(priceBox);
        });
    }

    function init() {
        const grid = document.getElementById(GRID_ID);
        if (!grid) {
            console.warn('[Created Set Price Display] #product-grid was not found; script did not attach.');
            return;
        }

        // Update cards already present, then keep up with page changes, searches,
        // pagination, and switches between grid/list layouts.
        updateCreatedSetCards(grid);

        const observer = new MutationObserver(() => updateCreatedSetCards(grid));
        observer.observe(grid, { childList: true, subtree: true });

        console.info('[Created Set Price Display] Ready.');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
