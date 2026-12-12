import Vue from 'vue'
import Guide from '<%= options.guide %>'

// The guide is a small Vue app of its own, added to the end of the page once
// the site has drawn. It shares the site's router, so its links change the
// page without a reload.
export default ({ app }) => {
  window.onNuxtReady(() => {
    const place = document.createElement('div')
    document.body.appendChild(place)
    new Vue({ router: app.router, render: (h) => h(Guide) }).$mount(place)
  })
}
