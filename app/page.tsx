import "../styles/restaurant.css";
import RestaurantRuntime from "../components/manager/RestaurantRuntime";

export default function RestaurantManager() {
  return (
    <>
      <div id="app" className="app">
        <aside className="sidebar" id="sidebar" aria-label="Main navigation">
          <div className="sidebar-brand">
            <img
              src="/assets/images/al-zafira-logo.png"
              alt=""
              className="brand-logo"
              id="brandLogo"
            />
            <div className="brand-text">
              <strong id="brandName">{"Al Zafira"}</strong>
              <span>{"Restaurant Manager"}</span>
            </div>
          </div>
          <nav className="sidebar-nav" id="sidebarNav" />
          <div className="sidebar-footer">
            <div
              className="demo-pill"
              title="Restaurant records are stored in this browser. Table orders sync through the local server."
            >
              <span className="dot" />
              {" Demo mode · data saved locally\n        "}
            </div>
          </div>
        </aside>
        <div className="sidebar-backdrop" id="sidebarBackdrop" />
        <div className="main">
          <header className="topbar">
            <button
              className="icon-btn only-mobile"
              id="menuToggle"
              aria-label="Open menu" />
            <button
              className="icon-btn only-desktop"
              id="collapseToggle"
              aria-label="Collapse sidebar" />
            <div className="topbar-title">
              <h1 id="pageTitle" />
              <span id="pageSubtitle" className="muted" />
            </div>
            <div className="topbar-actions">
              <div className="clock hide-sm" id="clock" />
              <a
                href="#/pos"
                className="btn btn-gold hide-sm"
                id="quickNewOrder" />
              <button
                className="icon-btn bell"
                id="bellBtn"
                aria-label="Notifications"
              >
                <svg className="ic " viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
                </svg>
                <span className="badge-count" id="bellCount" hidden />
              </button>
              <button
                className="user-chip"
                id="userChip"
                aria-label="Switch user" />
            </div>
          </header>
          <main className="view" id="view" tabIndex={-1} />
        </div>
      </div>
      <div id="modalRoot" />
      <div id="toastRoot" className="toast-root" aria-live="polite" />
      <div id="tooltip" className="chart-tooltip" hidden />
      <div id="printArea" className="print-area" />
      <RestaurantRuntime />
    </>
  );
}
