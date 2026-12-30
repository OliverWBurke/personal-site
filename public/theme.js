/*
 * The visitor's theme choice. Loaded as a blocking script in <head>, so a
 * stored choice is on <html> before first paint. With no stored choice nothing
 * is set and the page follows the system setting.
 *
 * A click on any <button data-theme-toggle> switches to the opposite of the
 * theme shown and stores it. CSS picks the button's label.
 */
;(function () {
  'use strict'

  var KEY = 'theme'
  var root = document.documentElement
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)')

  function readStored() {
    try {
      var value = localStorage.getItem(KEY)
      return value === 'light' || value === 'dark' ? value : null
    } catch {
      return null // Storage is blocked.
    }
  }

  function shown() {
    var system = systemDark.matches ? 'dark' : 'light'
    return root.getAttribute('data-theme') || system
  }

  var stored = readStored()
  if (stored) root.setAttribute('data-theme', stored)
  // Toggles stay hidden until this class is set, so without JavaScript there
  // is no button that does nothing.
  root.classList.add('js')

  document.addEventListener('click', function (event) {
    if (!event.target.closest('[data-theme-toggle]')) return
    var next = shown() === 'dark' ? 'light' : 'dark'
    root.setAttribute('data-theme', next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Storage is blocked: the choice lasts for this page only.
    }
  })
})()
