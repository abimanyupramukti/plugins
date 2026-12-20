const SIDEBARS_KEY = "plan-sidebars";
const SIDEBARS_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1.75 2.75h12.5v10.5H1.75zM5 2.75v10.5M11 2.75v10.5"/></svg>';

function rememberSidebars(state) {
  try {
    localStorage.setItem(SIDEBARS_KEY, state);
  } catch {}
}

function hydrateSidebars(button) {
  const root = document.documentElement;
  const areHidden = () => root.dataset.sidebars === "hidden";
  const paint = () => {
    button.title = areHidden() ? "Show sidebars (B)" : "Hide sidebars (B)";
    button.setAttribute("aria-pressed", String(areHidden()));
  };
  button.innerHTML = SIDEBARS_ICON;
  button.onclick = () => {
    root.dataset.sidebars = areHidden() ? "shown" : "hidden";
    rememberSidebars(root.dataset.sidebars);
    paint();
  };
  paint();
}

function toggleSidebarsIfOffered(button) {
  if (button.offsetParent) {
    button.click();
  }
}
