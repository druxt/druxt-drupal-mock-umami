<!--
  The demo's guide: the "Try this demo" card in the corner of the site.

  Its steps are in steps.json, beside this file. Change a step there and the
  card changes as you save.
-->
<template>
  <aside class="demo-guide" :class="{ 'demo-guide--closed': !open }" aria-label="Try this demo">
    <button v-if="!open" ref="tab" class="demo-guide__tab" type="button" @click="show">
      <DemoMark class="demo-guide__mark" mono />
      Try this demo
    </button>

    <div v-else class="demo-guide__card">
      <header class="demo-guide__head">
        <strong class="demo-guide__title"><DemoMark class="demo-guide__mark" />Try this demo</strong>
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
            <!-- Where to look comes first: the page the step changes, then what to do. -->
            <p v-if="step.to || step.href">
              <nuxt-link v-if="step.to" class="demo-guide__go" :to="step.to">{{ step.go }}</nuxt-link>
              <a v-else class="demo-guide__go" :href="step.href" target="_blank" rel="noopener">{{ step.go }}</a>
            </p>
            <p>{{ step.body }}</p>
            <template v-if="step.file">
              <p class="demo-guide__label">Open</p>
              <div class="demo-guide__snippet">
                <code>{{ step.file }}</code>
                <button class="demo-guide__copy" type="button" :aria-label="`Copy ${step.file}`" @click="copy(step.file)">
                  {{ copied === step.file ? 'Copied' : 'Copy' }}
                </button>
              </div>
              <p v-if="canOpen && opening !== 'failed'">
                <button class="demo-guide__open" type="button" :disabled="opening === 'busy'" @click="openFile(step.file)">
                  Open in the editor
                </button>
              </p>
              <p v-if="opening === 'failed'" class="demo-guide__note" role="status">
                The editor did not open. Find the file in the list on the left.
              </p>
            </template>
            <!-- An edit reads as a diff: the line to take out after a -, and
                 the line to put in after a +. Copy takes the line without
                 its sign. -->
            <div v-if="step.find && (step.change || step.remove)" class="demo-guide__diff">
              <div
                v-for="line in diff(step)"
                :key="line.sign"
                class="demo-guide__line"
                :class="`demo-guide__line--${line.sign === '+' ? 'in' : 'out'}`"
              >
                <code
                  ><span class="demo-guide__sign" aria-hidden="true">{{ line.sign }}</span
                  ><span class="demo-guide__hidden">{{ line.label }}: </span>{{ line.text }}</code
                >
                <button
                  class="demo-guide__copy"
                  type="button"
                  :aria-label="`Copy the line to ${line.sign === '+' ? 'put in' : 'take out'}`"
                  @click="copy(line.text)"
                >
                  {{ copied === line.text ? 'Copied' : 'Copy' }}
                </button>
              </div>
            </div>
            <template v-else-if="step.find">
              <p class="demo-guide__label">Find</p>
              <div class="demo-guide__snippet">
                <code>{{ step.find }}</code>
                <button class="demo-guide__copy" type="button" aria-label="Copy the line to find" @click="copy(step.find)">
                  {{ copied === step.find ? 'Copied' : 'Copy' }}
                </button>
              </div>
            </template>
            <template v-if="step.copy">
              <p class="demo-guide__label">Copy it to</p>
              <div class="demo-guide__snippet">
                <code>{{ step.copy }}</code>
                <button class="demo-guide__copy" type="button" :aria-label="`Copy ${step.copy}`" @click="copy(step.copy)">
                  {{ copied === step.copy ? 'Copied' : 'Copy' }}
                </button>
              </div>
            </template>
            <p class="demo-guide__hidden" role="status">{{ copied ? 'Copied' : '' }}</p>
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

// The Druxt mark, as druxtjs.org draws it: three paths, each in its colour,
// or all in the text's colour on a coloured button. It is drawn here rather
// than taken from the theme, so the demo/ folder stands on its own.
const MARK = [
  [
    'M139 330l-1-2c-2-4-2-8-1-13H29L189 31l67 121 22-16-67-121c-1-2-9-14-22-14-6 0-15 2-22 15L5 303c-1 3-8 16-2 27 4 6 10 12 24 12h136c-14 0-21-6-24-12z',
    '#3498DB',
  ],
  [
    'M447 304L317 70c-2-2-9-15-22-15-6 0-15 3-22 15l-17 28v54l39-67 129 230h-49a23 23 0 0 1-2 14l-1 1c-6 11-21 12-23 12h76c3 0 17-1 24-12 3-5 5-14-2-26z',
    '#108775',
  ],
  [
    'M376 330v-1l1-2c1-4 2-8 1-12l-4-12-102-178-15-27h-1l-15 27-102 178-4 12a24 24 0 0 0 2 15c4 6 10 12 24 12h190c3 0 18-1 25-12zM256 152l93 163H163l93-163z',
    '#2F495E',
  ],
]

const DemoMark = {
  functional: true,
  props: { mono: { type: Boolean, default: false } },
  render: (h, { props, data }) =>
    h(
      'svg',
      { ...data, attrs: { viewBox: '0 0 452 342', 'aria-hidden': 'true', focusable: 'false' } },
      MARK.map(([d, fill]) => h('path', { attrs: { d, fill: props.mono ? 'currentColor' : fill } }))
    ),
}

// Where the browser keeps whether the card is open and which step is showing.
const KEY = 'demo-guide'

// The narrowest window, in pixels, that has room for the open card.
const ROOMY = 900

export default {
  name: 'DemoGuide',

  components: { DemoMark },

  props: {
    // Whether the server can open a file in the editor. It can while the site
    // runs for editing, as it does on StackBlitz.
    canOpen: { type: Boolean, default: false },
  },

  data: () => ({ steps, open: false, current: 0, opening: null, copied: null }),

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
    // A step's edit as diff lines: the line to take out, and the one to put in.
    diff(step) {
      return [
        { sign: '-', label: 'Take out', text: step.find },
        ...(step.change ? [{ sign: '+', label: 'Put in', text: step.change }] : []),
      ]
    },
    // Copy a file name or a line, without a diff's sign, and say so for a
    // moment. A browser that will not let the page write to the clipboard
    // gets the older way of copying a selection.
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        document.execCommand('copy')
        area.remove()
      }
      this.copied = text
      clearTimeout(this.copiedTimer)
      this.copiedTimer = setTimeout(() => (this.copied = null), 1500)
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
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
}
.demo-guide__title {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}
.demo-guide__mark {
  flex: none;
  width: 1.25rem;
  height: 0.95rem;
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
.demo-guide__line {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.3rem 0.4rem 0.3rem 0.5rem;
}
.demo-guide__body .demo-guide__line code {
  flex: 1;
  display: flex;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  background: none;
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
}
.demo-guide__label {
  margin-bottom: 0.2rem;
}
.demo-guide__snippet {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  margin: 0 0 0.5rem;
}
.demo-guide__body .demo-guide__snippet code {
  flex: 1;
  margin: 0;
}
.demo-guide__copy {
  flex: none;
  padding: 0.1rem 0.5rem;
  border: 1px solid #b9c5c1;
  border-radius: 0.25rem;
  background: #fff;
  color: #1c2b28;
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
}
.demo-guide__copy:hover,
.demo-guide__copy:focus-visible {
  border-color: #108775;
  color: #0b6457;
}
.demo-guide__line--out {
  background: #fde8e8;
  color: #7a1d1d;
}
.demo-guide__line--in {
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
