(function () {
  const veil = document.querySelector(".veil");
  const TRANSITION_MS = 550;
  let navigating = false;

  function coverAndGo(url) {
    if (navigating) return;
    navigating = true;
    veil.classList.add("is-covering");
    window.setTimeout(function () {
      window.location.href = url;
    }, TRANSITION_MS);
  }

  document.addEventListener("click", function (event) {
    const link = event.target.closest("a");
    if (!link || link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const href = link.getAttribute("href");
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:")) return;

    if (href.startsWith("#")) {
      const target = document.querySelector(href);
      if (target) {
        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.pushState(null, "", href);
      }
      return;
    }

    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    event.preventDefault();
    coverAndGo(url.href);
  });

  window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
      navigating = false;
      veil.classList.remove("is-covering");
      veil.style.animation = "none";
      void veil.offsetWidth;
      veil.style.animation = "";
    }
  });

  const revealTargets = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -40px 0px" });
    revealTargets.forEach(function (el) {
      observer.observe(el);
    });
  } else {
    revealTargets.forEach(function (el) {
      el.classList.add("is-visible");
    });
  }

  const cart = new Map();

  const cartPanel = document.querySelector(".cart-panel");
  const cartScrim = document.querySelector(".cart-scrim");
  const cartOpenBtns = document.querySelectorAll(".cart-btn");
  const cartCloseBtn = document.querySelector(".cart-close");
  const cartItemsEl = document.querySelector(".cart-items");
  const cartEmptyEl = document.querySelector(".cart-empty");
  const cartTotalEl = document.querySelector(".cart-total strong");
  const cartCheckoutBtn = document.querySelector(".cart-checkout");
  const cartCountEls = document.querySelectorAll(".cart-count");

  function money(value) {
    return "$" + value.toFixed(2);
  }

  function cartCount() {
    let count = 0;
    cart.forEach(function (entry) {
      count += entry.qty;
    });
    return count;
  }

  function cartTotal() {
    let total = 0;
    cart.forEach(function (entry) {
      total += entry.price * entry.qty;
    });
    return total;
  }

  function renderCart() {
    cartItemsEl.innerHTML = "";
    cart.forEach(function (entry, name) {
      const li = document.createElement("li");
      li.innerHTML =
        '<span class="cart-item-name"></span>' +
        '<span class="cart-item-price"></span>' +
        '<span class="cart-item-controls">' +
        '<button class="qty-btn" type="button" data-action="minus" aria-label="Remove one">−</button>' +
        '<span class="cart-qty"></span>' +
        '<button class="qty-btn" type="button" data-action="plus" aria-label="Add one">+</button>' +
        '<button class="cart-remove" type="button" data-action="remove">Remove</button>' +
        "</span>";
      li.querySelector(".cart-item-name").textContent = name;
      li.querySelector(".cart-item-price").textContent = money(entry.price * entry.qty);
      li.querySelector(".cart-qty").textContent = entry.qty;
      li.querySelector('[data-action="minus"]').dataset.item = name;
      li.querySelector('[data-action="plus"]').dataset.item = name;
      li.querySelector('[data-action="remove"]').dataset.item = name;
      cartItemsEl.appendChild(li);
    });

    const count = cartCount();
    cartCountEls.forEach(function (el) {
      el.textContent = count;
    });
    cartTotalEl.textContent = money(cartTotal());
    cartEmptyEl.classList.toggle("hidden", count > 0);
    cartCheckoutBtn.disabled = count === 0;
    cartCheckoutBtn.textContent = "Place Order";
  }

  function bumpBadge() {
    cartCountEls.forEach(function (el) {
      el.classList.remove("bump");
      void el.offsetWidth;
      el.classList.add("bump");
    });
  }

  document.addEventListener("click", function (event) {
    const addBtn = event.target.closest(".add-btn");
    if (addBtn) {
      const name = addBtn.dataset.item;
      const price = parseFloat(addBtn.dataset.price);
      const entry = cart.get(name) || { price: price, qty: 0 };
      entry.qty += 1;
      cart.set(name, entry);
      renderCart();
      bumpBadge();
      addBtn.textContent = "Added ✓";
      window.setTimeout(function () {
        addBtn.textContent = "Add to Order";
      }, 1200);
      return;
    }

    if (event.target.closest(".cart-btn")) {
      cartPanel.classList.add("is-open");
      cartScrim.classList.add("is-open");
      return;
    }

    if (event.target.closest(".cart-close") || event.target === cartScrim) {
      cartPanel.classList.remove("is-open");
      cartScrim.classList.remove("is-open");
      return;
    }

    const qtyBtn = event.target.closest(".qty-btn, .cart-remove");
    if (qtyBtn) {
      const name = qtyBtn.dataset.item;
      const action = qtyBtn.dataset.action;
      const entry = cart.get(name);
      if (!entry) return;
      if (action === "plus") entry.qty += 1;
      if (action === "minus") entry.qty -= 1;
      if (action === "remove" || entry.qty <= 0) {
        cart.delete(name);
      }
      renderCart();
      return;
    }

    if (event.target.closest(".cart-checkout")) {
      cartCheckoutBtn.textContent = "Order placed — see you soon ✓";
      cartCheckoutBtn.disabled = true;
      window.setTimeout(function () {
        cart.clear();
        renderCart();
        cartPanel.classList.remove("is-open");
        cartScrim.classList.remove("is-open");
      }, 1800);
    }
  });

  const toTop = document.querySelector(".to-top");
  if (toTop) {
    window.addEventListener("scroll", function () {
      toTop.classList.toggle("is-visible", window.scrollY > 500);
    }, { passive: true });

    toTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  renderCart();
})();
