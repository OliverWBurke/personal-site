/* Opens the print dialog from any <button data-print>. */
document.addEventListener('click', function (event) {
  if (event.target.closest('[data-print]')) window.print()
})
