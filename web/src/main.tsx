import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { AuthGate } from "./components/auth-gate";
import { ThemeProvider } from "./theme";
import { AppErrorBoundary } from "./components/error-boundary";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <HashRouter>
        <ThemeProvider>
          <AuthGate><App /></AuthGate>
        </ThemeProvider>
      </HashRouter>
    </AppErrorBoundary>
  </React.StrictMode>,
);
