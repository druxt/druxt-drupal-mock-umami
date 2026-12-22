/**
 * Copies text. A browser that will not let the page write to the clipboard
 * gets the older way of copying a selection.
 *
 * @param {string} text - The text to copy.
 * @param {Navigator} [nav] - The browser's navigator.
 * @param {Document} [doc] - The document.
 * @returns {Promise<boolean>} Whether the text was copied.
 */
export async function copyText(text, nav = navigator, doc = document) {
  try {
    await nav.clipboard.writeText(text)
    return true
  } catch {
    const area = doc.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    doc.body.appendChild(area)
    try {
      area.select()
      return doc.execCommand('copy')
    } catch {
      return false
    } finally {
      area.remove()
    }
  }
}
