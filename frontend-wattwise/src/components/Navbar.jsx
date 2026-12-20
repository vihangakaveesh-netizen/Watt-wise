import React, { useContext, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import AuthContext from "../context/authcontext.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import "./Navbar.css";

const USER_LINKS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/usage-questionnaire", label: "Usage Survey" },
  { to: "/budget-setup", label: "Budget" },
  { to: "/appliancec-entry", label: "Appliances" },
  { to: "/profile", label: "Profile" },
];

const ADMIN_LINKS = [
  { to: "/admin/dashboard", label: "Dashboard" },
  { to: "/reports", label: "Reports" },
];

export default function Navbar() {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  // Public pages (login/register) still get a theme toggle.
  if (!user) {
    return (
      <div className="ww-floating-toggle">
        <ThemeToggle />
      </div>
    );
  }

  const links = user.role === "admin" ? ADMIN_LINKS : user.role === "user" ? USER_LINKS : [];

  const handleLogout = () => {
    // Show confirm dialog before logging out
    if (window.confirm("Are you sure you want to logout?")) {
      setMenuOpen(false);
      logout();
      navigate("/login");
      alert("Successfully logged out");
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to={links[0]?.to || "/login"} className="navbar-logo" onClick={() => setMenuOpen(false)}>
          <span className="navbar-logo-mark" aria-hidden="true">⚡</span>
          WattWise
        </NavLink>

        <button
          type="button"
          className="navbar-menu-btn"
          aria-expanded={menuOpen}
          aria-controls="navbar-links"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="ww-sr-only">Toggle navigation</span>
          <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
        </button>

        <nav
          id="navbar-links"
          className={`navbar-collapse${menuOpen ? " open" : ""}`}
          aria-label="Main navigation"
        >
          <ul className="navbar-links">
            {links.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} onClick={() => setMenuOpen(false)}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="navbar-actions">
            <span className="navbar-role">{user.role === "admin" ? "Admin" : "User"}</span>
            <ThemeToggle />
            <button type="button" className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}
