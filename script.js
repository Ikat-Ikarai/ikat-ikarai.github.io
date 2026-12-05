const HOVER_TITLE_GROW_MS = 140;
const HOVER_TITLE_SHRINK_MS = 220;

// basic logic of 
// HoverTitle component
// is built by DeepSeek

class HoverTitle extends HTMLHeadingElement {
    #textEl = null;
    #blockEl = null;
    #original = "";
    #runId = 0;
    #hovering = false;
    #observer = null;

    #onEnter = () => {
        if (this.#hovering) return;
        this.#hovering = true;
        this.#ensureStructure();
        this.#play();
    };

    #onLeave = () => {
        this.#hovering = false;
        this.#reset();
    };

    // The parser may connect the element before its text children exist, so the
    // inner structure is built once the text is actually present.
    connectedCallback() {
        if (this.textContent.trim()) {
            this.#ensureStructure();
            return;
        }

        this.#observer = new MutationObserver(() => {
            if (!this.textContent.trim()) return;
            this.#observer.disconnect();
            this.#observer = null;
            this.#ensureStructure();
        });
        this.#observer.observe(this, { childList: true, characterData: true, subtree: true });
    }

    disconnectedCallback() {
        this.#observer?.disconnect();
        this.#observer = null;
    }

    #ensureStructure() {
        if (this.#textEl) return;

        this.#original = this.textContent.trim();

        const textEl = document.createElement("span");
        textEl.className = "hover-title__text";
        textEl.textContent = this.#original;

        const blockEl = document.createElement("span");
        blockEl.className = "hover-title__block";
        blockEl.setAttribute("aria-hidden", "true");

        textEl.append(blockEl);
        this.replaceChildren(textEl);

        this.#textEl = textEl;
        this.#blockEl = blockEl;

        // Only the rendered text should react to hover, not the full-width h1.
        textEl.addEventListener("mouseenter", this.#onEnter);
        textEl.addEventListener("mouseleave", this.#onLeave);
    }

    #target() {
        return this.getAttribute("target") ?? this.#original;
    }

    #showText(value) {
        const node = this.#textEl.firstChild;
        if (node && node.nodeType === Node.TEXT_NODE) node.nodeValue = value;
    }

    async #reset() {
        const id = ++this.#runId;

        const block = this.#blockEl;
        if (!block) return;

        block.getAnimations().forEach((anim) => anim.cancel());
        block.style.visibility = "hidden";
        block.style.width = "0%";
        block.style.insetInlineStart = "0";
        block.style.insetInlineEnd = "auto";

        const textEl = this.#textEl;
        textEl.getAnimations().forEach((anim) => anim.cancel());
        textEl.style.width = "";
        textEl.style.minHeight = "";

        const current = textEl.firstChild?.nodeValue ?? "";
        if (current === this.#original) {
            textEl.style.opacity = "";
            return;
        }

        const fadeOut = textEl.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: 150, easing: "ease-out", fill: "forwards" }
        );

        try {
            await fadeOut.finished;
        } catch {
            return;
        }
        if (id !== this.#runId) return;

        this.#showText(this.#original);
        textEl.style.opacity = "0";
        fadeOut.cancel();

        const fadeIn = textEl.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: 180, easing: "ease-in", fill: "forwards" }
        );

        try {
            await fadeIn.finished;
        } catch {
            return;
        }
        if (id !== this.#runId) return;

        textEl.style.opacity = "";
        fadeIn.cancel();
    }

    async #play() {
        const block = this.#blockEl;
        if (!block) return;

        const id = ++this.#runId;
        const target = this.#target();

        const textEl = this.#textEl;
        textEl.getAnimations().forEach((anim) => anim.cancel());
        textEl.style.opacity = "";
        textEl.style.width = "";
        textEl.style.minHeight = "";
        this.#showText(this.#original);

        // Measure both texts at their natural (possibly wrapped) size.
        const originalRect = textEl.getBoundingClientRect();
        this.#showText(target);
        const targetRect = textEl.getBoundingClientRect();
        this.#showText(this.#original);

        // Keep the hover box at the larger size for the whole hover session, so
        // swapping to a smaller text cannot drop the pointer outside the box and
        // retrigger the animation.
        textEl.style.width = `${Math.max(originalRect.width, targetRect.width)}px`;
        textEl.style.minHeight = `${Math.max(originalRect.height, targetRect.height)}px`;

        if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
            this.#showText(target);
            return;
        }

        // Start at the logical start edge, then widen to cover the whole text.
        block.style.visibility = "visible";
        block.style.insetInlineStart = "0";
        block.style.insetInlineEnd = "auto";
        block.style.width = "0%";

        const grow = block.animate(
            [{ width: "0%" }, { width: "100%" }],
            { duration: HOVER_TITLE_GROW_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }
        );

        try {
            await grow.finished;
        } catch {
            return;
        }
        if (id !== this.#runId) return;

        // The block fully covers the text now, so swap it while it is hidden.
        this.#showText(target);

        // Re-anchor to the logical end edge and narrow until it disappears.
        block.style.width = "100%";
        grow.cancel();
        block.style.insetInlineStart = "auto";
        block.style.insetInlineEnd = "0";

        const shrink = block.animate(
            [{ width: "100%" }, { width: "0%" }],
            { duration: HOVER_TITLE_SHRINK_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }
        );

        try {
            await shrink.finished;
        } catch {
            return;
        }
        if (id !== this.#runId) return;

        block.style.width = "0%";
        block.style.visibility = "hidden";
        shrink.cancel();
    }
}

customElements.define("hover-title", HoverTitle, { extends: "h1" });