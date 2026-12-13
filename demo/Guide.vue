<!--
  The demo's guide: the "Try this demo" card in the corner of the site.

  Its steps are in steps.json, beside this file. Change a step there and the
  card changes as you save.
-->
<template>
  <aside class="demo-guide" :class="{ 'demo-guide--closed': !open }" aria-label="Try this demo">
    <button v-if="!open" ref="tab" class="demo-guide__tab" type="button" @click="show">
      Try this demo
    </button>

    <div v-else class="demo-guide__card">
      <header class="demo-guide__head">
        <strong>Try this demo</strong>
        <button ref="hide" class="demo-guide__hide" type="button" @click="hide">Hide</button>
      </header>

      <p class="demo-guide__intro">
        This site is running in your browser. Edit a file on the left and the page follows.
      </p>

      <ol class="demo-guide__steps">
        <li v-for="(step, index) in steps" :key="step.title">
          <button
            class="demo-guide__step"
            type="button"
            :aria-expanded="String(index === current)"
            @click="choose(index)"
          >
            <span class="demo-guide__number">{{ index + 1 }}</span>
            {{ step.title }}
          </button>

          <div v-if="index === current" class="demo-guide__body">
            <p>{{ step.body }}</p>
            <p v-if="step.file">
              Open
              <code>{{ step.file }}</code>
            </p>
            <p v-if="step.file && canOpen && opening !== 'failed'">
              <button class="demo-guide__open" type="button" :disabled="opening === 'busy'" @click="openFile(step.file)">
                Open in the editor
              </button>
            </p>
            <p v-if="step.file && opening === 'failed'" class="demo-guide__note" role="status">
              The editor did not open. Find the file in the list on the left.
            </p>
            <!-- An edit reads as a diff: the line to take out after a -, and
                 the line to put in after a +. -->
            <div v-if="step.find && (step.change || step.remove)" class="demo-guide__diff">
              <code class="demo-guide__line demo-guide__line--out"
                ><span class="demo-guide__sign" aria-hidden="true">-</span
                ><span class="demo-guide__hidden">Take out: </span>{{ step.find }}</code
              >
              <code v-if="step.change" class="demo-guide__line demo-guide__line--in"
                ><span class="demo-guide__sign" aria-hidden="true">+</span
                ><span class="demo-guide__hidden">Put in: </span>{{ step.change }}</code
              >
            </div>
            <p v-else-if="step.find">
              Find
              <code>{{ step.find }}</code>
            </p>
            <p v-if="step.copy">
              Copy it to
              <code>{{ step.copy }}</code>
            </p>
            <nuxt-link v-if="step.to" class="demo-guide__go" :to="step.to">{{ step.go }}</nuxt-link>
            <a v-if="step.href" class="demo-guide__go" :href="step.href" target="_blank" rel="noopener">{{
              step.go
            }}</a>
          </div>
        </li>
      </ol>

      <p class="demo-guide__foot">
        The same steps, with more detail, are in <code>DEMO.md</code>. To turn this card off, set
        <code>demo: false</code> in <code>nuxt.config.js</code>.
      </p>
    </div>
  </aside>
</template>

<script>
import steps from './steps.json'

// Where the browser keeps whether the card is open and which step is showing.
const KEY = 'demo-guide'

// The narrowest window, in pixels, that has room for the open card.
const ROOMY = 900

export default {
  name: 'DemoGuide',

  props: {
    // Whether the server can open a file in the editor. It can while the site
    // runs for editing, as it does on StackBlitz.
    canOpen: { type: Boolean, default: false },
  },

  data: () => ({ steps, open: false, current: 0, opening: null }),

  // The card starts open where there is room for it beside the page, and as a
  // button where there is not, as in a narrow preview. A reader who hid or
  // opened it, or moved on to step 3, finds it that way after a reload.
  mounted() {
    this.open = window.innerWidth >= ROOMY
    try {
      const kept = JSON.parse(window.localStorage.getItem(KEY) || '{}')
      if (typeof kept.open === 'boolean') this.open = kept.open
      if (Number.isInteger(kept.current) && this.steps[kept.current]) this.current = kept.current
    } catch {
      // Nothing kept, or nothing readable: the width decides.
    }
  },

  methods: {
    // The button that was pressed goes with the view it was in, so focus
    // moves to the one that takes its place: Hide in the card, and the card's
    // button once it is hidden.
    show() {
      this.open = true
      this.keep()
      this.$nextTick(() => this.$refs.hide?.focus())
    },
    hide() {
      this.open = false
      this.keep()
      this.$nextTick(() => this.$refs.tab?.focus())
    },
    choose(index) {
      this.current = index
      this.keep()
    },
    // Ask the server to open the step's file in the editor. Where it cannot,
    // the card says to find the file instead, and stops offering the button.
    async openFile(file) {
      this.opening = 'busy'
      try {
        const res = await fetch(`/_demo/open?file=${encodeURIComponent(file)}`, { method: 'POST' })
        this.opening = res.ok ? null : 'failed'
      } catch {
        this.opening = 'failed'
      }
    },
    keep() {
      try {
        window.localStorage.setItem(KEY, JSON.stringify({ open: this.open, current: this.current }))
      } catch {
        // A browser that keeps nothing: the card still works for this visit.
      }
    },
  },
}
</script>

<style scoped>
.demo-guide {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  z-index: 2000;
  width: 22rem;
  max-width: calc(100vw - 2rem);
  font:
    0.875rem/1.45 system-ui,
    sans-serif;
  color: #1c2b28;
}
.demo-guide--closed {
  width: auto;
}
.demo-guide__tab,
.demo-guide__go {
  display: inline-block;
  padding: 0.5rem 0.9rem;
  border: 0;
  border-radius: 999px;
  background: #108775;
  color: #fff;
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.demo-guide__tab {
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
}
.demo-guide__card {
  max-height: calc(100vh - 2rem);
  overflow: auto;
  padding: 1rem;
  border-radius: 0.75rem;
  background: #fff;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.28);
}
.demo-guide__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 1rem;
}
.demo-guide__hide {
  border: 0;
  background: none;
  color: #0c6657;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.demo-guide__intro,
.demo-guide__foot {
  margin: 0.5rem 0;
  color: #4a5a57;
}
.demo-guide__foot {
  margin-bottom: 0;
  font-size: 0.8125rem;
}
.demo-guide__steps {
  margin: 0;
  padding: 0;
  list-style: none;
}
.demo-guide__steps > li {
  border-top: 1px solid #e3e9e7;
}
.demo-guide__step {
  display: flex;
  gap: 0.6rem;
  align-items: center;
  width: 100%;
  padding: 0.6rem 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.demo-guide__number {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  background: #e6f3f1;
  color: #0c6657;
  line-height: 1.5rem;
  text-align: center;
}
.demo-guide__body {
  padding: 0 0 0.8rem 2.1rem;
}
.demo-guide__body p {
  margin: 0 0 0.5rem;
}
.demo-guide code {
  padding: 0.1rem 0.3rem;
  border-radius: 0.25rem;
  background: #f1f4f3;
  color: #1c2b28;
  font-size: 0.8125rem;
  word-break: break-word;
}
.demo-guide__diff {
  margin: 0 0 0.5rem;
  border: 1px solid #d5ddda;
  border-radius: 0.375rem;
  overflow: hidden;
}
.demo-guide__body .demo-guide__line {
  display: flex;
  gap: 0.5rem;
  margin: 0;
  padding: 0.3rem 0.5rem;
  border-radius: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
}
.demo-guide__body .demo-guide__line--out {
  background: #fde8e8;
  color: #7a1d1d;
}
.demo-guide__body .demo-guide__line--in {
  background: #e3f6e9;
  color: #14532d;
}
.demo-guide__sign {
  flex: none;
  font-weight: 700;
  user-select: none;
}
.demo-guide__hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.demo-guide__open {
  padding: 0.35rem 0.8rem;
  border: 1px solid #108775;
  border-radius: 999px;
  background: #fff;
  color: #0b6457;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.demo-guide__open:disabled {
  cursor: progress;
  opacity: 0.6;
}
.demo-guide__note {
  color: #5b5b5b;
  font-size: 0.9em;
}
.demo-guide__body code {
  display: block;
  margin-top: 0.2rem;
}
@media (max-width: 30rem) {
  .demo-guide {
    right: 0.5rem;
    bottom: 0.5rem;
  }
}
</style>
