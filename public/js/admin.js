(function () {
  const filter = document.querySelector('#lead-filter');
  if (!filter) return;
  filter.addEventListener('input', () => {
    const query = filter.value.trim().toLowerCase();
    document.querySelectorAll('[data-filter-row]').forEach((row) => {
      const text = row.textContent.toLowerCase();
      row.hidden = Boolean(query) && !text.includes(query);
    });
  });
})();
