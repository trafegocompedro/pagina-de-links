// Admin: pede confirmação antes de excluir ou remover. É o único script do admin.
document.addEventListener("submit", function (e) {
  var botao = e.submitter;
  if (!botao || !botao.dataset.confirmar) return;
  if (!window.confirm(botao.dataset.confirmar)) e.preventDefault();
});
