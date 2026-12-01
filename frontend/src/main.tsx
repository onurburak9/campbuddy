import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import "driver.js/dist/driver.css";
import "./styles/tour.css";
import App from "./App";
import { ApiError } from "./api/client";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider } from "./contexts/AuthContext";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      // Retry once, except a 404: it won't change on retry, and retrying only
      // delays the "Scan not found" view for a bad or foreign /scans/:id link.
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status === 404) && failureCount < 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>
);
