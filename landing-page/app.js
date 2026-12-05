(() => {
  const header = document.querySelector('.site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  const menuButton = header?.querySelector('.menu-button');

  if (header && inner && menu && menuButton) {
    let lastCollapsedWidth = 0;

    const setMenuOpen = (open) => {
      const canOpen = open && !header.classList.contains('is-wide');
      menu.classList.toggle('is-open', canOpen);
      menu.hidden = !canOpen;
      menuButton.setAttribute('aria-expanded', String(canOpen));
    };

    menuButton.addEventListener('click', () => {
      setMenuOpen(!menu.classList.contains('is-open'));
    });

    const syncNavbarLayout = (isResizeGrowCheck = false) => {
      const wasWide = header.classList.contains('is-wide');
      const currentWidth = header.clientWidth;

      if (!wasWide && isResizeGrowCheck && currentWidth <= lastCollapsedWidth) {
        return;
      }

      const wasOpen = !wasWide && menu.classList.contains('is-open');
      setMenuOpen(false);

      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      menu.hidden = false;

      const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

      if (!fitsInline) {
        header.classList.remove('is-wide');
        menu.hidden = true;
        lastCollapsedWidth = currentWidth;
        if (wasOpen) {
          setMenuOpen(true);
        }
      } else {
        lastCollapsedWidth = 0;
        menu.classList.remove('is-open');
        menu.hidden = false;
        menuButton.setAttribute('aria-expanded', 'false');
      }

      requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    // Close the mobile menu after a navigation link is chosen.
    menu.addEventListener('click', (event) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (link && !header.classList.contains('is-wide')) {
        setMenuOpen(false);
      }
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === header) {
          syncNavbarLayout(true);
        } else {
          syncNavbarLayout(false);
        }
      }
    });

    syncNavbarLayout(false);
    resizeObserver.observe(header);
    resizeObserver.observe(menu);
  }

  // Interactive screenshot gallery quick-jump controls
  const pillButtons = Array.from(document.querySelectorAll('.filter-pill[data-shot-target]'));
  const shotCards = Array.from(document.querySelectorAll('.shot-card[id]'));

  if (pillButtons.length > 0 && shotCards.length > 0) {
    const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const selectShot = (targetId, scrollIntoView = true) => {
      for (const btn of pillButtons) {
        btn.setAttribute('aria-pressed', String(btn.dataset.shotTarget === targetId));
      }
      for (const card of shotCards) {
        card.classList.toggle('is-selected', card.id === targetId);
      }
      if (scrollIntoView) {
        const target = document.getElementById(targetId);
        target?.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      }
    };

    for (const btn of pillButtons) {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.shotTarget;
        if (targetId) {
          selectShot(targetId, true);
        }
      });
    }
  }
})();
