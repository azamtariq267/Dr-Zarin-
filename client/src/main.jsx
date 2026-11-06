import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";
import { ThemeContextProvider } from "./context/ThemeContext";
import { AuthProvider } from "./context/AuthContext";
import { SiteProvider } from "./context/SiteContext";
import ToastProvider from "./components/ToastProvider";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <ToastProvider>
      <ThemeContextProvider>
        
          <AuthProvider><SiteProvider><App /></SiteProvider></AuthProvider>
        
      </ThemeContextProvider>
    </ToastProvider>
  </BrowserRouter>
);
