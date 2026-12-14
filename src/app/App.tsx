import { RouterProvider } from "react-router";
import { Analytics } from "@vercel/analytics/react";
import { router } from "./routes";
import { StudyThemeProvider } from "./utils/theme";

export default function App() {
  return (
    <StudyThemeProvider>
      <RouterProvider router={router} />
      <Analytics />
    </StudyThemeProvider>
  );
}
