import { CONFIG } from "./config.js";
import {
  computeTotal,
  formatDisplayAmount,
  buildPaypalUrl,
  isSellerConfigured,
  isWebsiteConfigured,
  validateConfig,
} from "./logic.js";

const el = (id) => document.getElementById(id);
const UNAVAILABLE = "Paiement en ligne indisponible, voyez avec le vendeur.";
// L'ecran de paiement est dans l'adresse : le bouton retour du telephone
// revient a l'accueil au lieu de quitter la page.
const PAY_HASH = "#payer";

// Etat de l'ecran de paiement.
let selectedSeller = null;
let quantity = 1;

// Config invalide (prix pas un nombre, quantite max manquante, etc.) : on
// n'essaie surtout pas de "reparer" a la volee, on affiche l'erreur et on
// bloque le paiement.
const configErrors = validateConfig(CONFIG);
const configValid = configErrors.length === 0;

// --- Ecran d'accueil ---------------------------------------------------

function setupHome() {
  if (!configValid) {
    el("price-note").textContent = UNAVAILABLE;
  } else {
    el("price-note").textContent =
      `${formatDisplayAmount(CONFIG.pricePerBox)} la boîte de ${CONFIG.boxSize}`;
  }

  // Tant que le site n'existe pas, une simple ligne l'annonce : pas de lien mort.
  const hasWebsite = isWebsiteConfigured(CONFIG);
  if (hasWebsite) el("btn-website").href = CONFIG.websiteUrl;
  el("btn-website").classList.toggle("hidden", !hasWebsite);
  el("website-soon").classList.toggle("hidden", hasWebsite);

  let cameFromHome = false;
  el("btn-goto-pay").addEventListener("click", () => {
    cameFromHome = true;
    location.hash = PAY_HASH;
  });
  el("btn-back").addEventListener("click", () => {
    if (cameFromHome) history.back();
    else location.hash = "";
  });
  window.addEventListener("hashchange", () => {
    showScreen();
    // Le bouton utilise vient d'etre cache : on repart du titre.
    el(location.hash === PAY_HASH ? "pay-title" : "home-title").focus();
    window.scrollTo(0, 0);
  });
  showScreen();
}

function showScreen() {
  const paying = location.hash === PAY_HASH;
  el("screen-home").classList.toggle("hidden", paying);
  el("screen-pay").classList.toggle("hidden", !paying);
}

// --- Vendeurs ----------------------------------------------------------

function setupSellers() {
  if (!configValid) {
    el("pay-warning").textContent = UNAVAILABLE;
    el("pay-warning").classList.remove("hidden");
    return;
  }

  const container = el("sellers");

  for (const seller of CONFIG.sellers) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seller";
    btn.textContent = seller.name;
    btn.setAttribute("aria-pressed", "false");
    btn.disabled = !isSellerConfigured(seller);
    btn.addEventListener("click", () => selectSeller(seller));
    container.appendChild(btn);
  }

  const configured = CONFIG.sellers.filter(isSellerConfigured);
  const configuredCount = configured.length;
  // Un seul choix possible : inutile de le demander.
  if (configuredCount === 1) selectSeller(configured[0]);

  if (configuredCount === 0) {
    // Aucun vendeur n'a de vrai pseudo PayPal.
    el("pay-warning").classList.remove("hidden");
  } else if (configuredCount < CONFIG.sellers.length) {
    // Au moins un vendeur est encore un placeholder.
    el("pay-warning").textContent =
      "Certains vendeurs ne sont pas encore disponibles.";
    el("pay-warning").classList.remove("hidden");
  }
}

function selectSeller(seller) {
  selectedSeller = seller;
  const buttons = el("sellers").querySelectorAll(".seller");
  CONFIG.sellers.forEach((s, i) => {
    buttons[i].setAttribute("aria-pressed", String(s.id === seller.id));
  });
  render();
}

// --- Quantite ----------------------------------------------------------

function setupQuantity() {
  el("qty-minus").addEventListener("click", () => changeQuantity(-1));
  el("qty-plus").addEventListener("click", () => changeQuantity(+1));
}

function changeQuantity(delta) {
  if (!configValid) return;
  quantity = Math.min(CONFIG.maxQuantity, Math.max(1, quantity + delta));
  render();
}

// --- Rendu -------------------------------------------------------------

// Sans lien : jamais de montant, jamais d'adresse PayPal.
function setPayLink(url, label) {
  const link = el("btn-pay");
  if (url === null) link.removeAttribute("href");
  else link.href = url;
  link.textContent = label;
  link.classList.toggle("hidden", url === null);
  el("btn-pay-blocked").classList.toggle("hidden", url !== null);
}

function render() {
  if (!configValid) {
    setPayLink(null, "");
    el("btn-pay-blocked").textContent = "Paiement indisponible";
    return;
  }

  el("qty-value").textContent = String(quantity);
  el("qty-minus").disabled = quantity <= 1;
  el("qty-plus").disabled = quantity >= CONFIG.maxQuantity;

  const total = computeTotal(quantity, CONFIG.pricePerBox);
  const boites = quantity > 1 ? "boîtes" : "boîte";
  el("summary").textContent =
    `${quantity} ${boites} = ${formatDisplayAmount(total)}`;

  const ready = selectedSeller !== null && isSellerConfigured(selectedSeller);

  if (ready) {
    setPayLink(
      buildPaypalUrl(selectedSeller, quantity, CONFIG),
      `Payer ${formatDisplayAmount(total)} via PayPal`,
    );
  } else {
    setPayLink(null, "");
  }
}

try {
  setupHome();
  setupSellers();
  setupQuantity();
  render();
} catch (err) {
  // Filet de securite : quoi qu'il arrive, le bouton payer reste bloque.
  // (voir aussi l'etat par defaut de #btn-pay dans index.html)
  console.error("Erreur d'initialisation :", err);
  setPayLink(null, "");
  const warning = el("pay-warning");
  if (warning) {
    warning.textContent = UNAVAILABLE;
    warning.classList.remove("hidden");
  }
}
