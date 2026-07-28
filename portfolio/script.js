// Grab every project card on the page
const cards = document.querySelectorAll(".card");

cards.forEach((card) => {
  const url = card.dataset.url;

  // Open the project's Vercel URL in a new tab
  const openProject = () => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  card.addEventListener("click", openProject);

  // Let keyboard users "click" the card with Enter or Space
  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openProject();
    }
  });
});
