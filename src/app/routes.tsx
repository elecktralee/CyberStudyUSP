import { createElement } from "react";
import { createBrowserRouter, Navigate } from "react-router";

import PresentationPage from "./pages/study/PresentationPage";
import ParticipantLoginPage from "./pages/study/ParticipantLoginPage";
import TCLEPage from "./pages/study/TCLEPage";
import SociodemographicPage from "./pages/study/SociodemographicPage";
import CSS33Page from "./pages/study/CSS33Page";
import GAD7Page from "./pages/study/GAD7Page";
import GSEPage from "./pages/study/GSEPage";
import IGTPage from "./pages/study/IGTPage";
import CompletionPage from "./pages/study/CompletionPage";

export const router = createBrowserRouter([
  { path: "/", Component: PresentationPage },
  { path: "/login", Component: ParticipantLoginPage },
  { path: "/tcle", Component: TCLEPage },
  { path: "/sociodemografico", Component: SociodemographicPage },
  { path: "/css33", Component: CSS33Page },
  { path: "/gad7", Component: GAD7Page },
  { path: "/gse", Component: GSEPage },
  { path: "/igt", Component: IGTPage },
  { path: "/conclusao", Component: CompletionPage },
  { path: "/retomar", element: createElement(Navigate, { to: "/login", replace: true }) },
  { path: "*", element: createElement(Navigate, { to: "/", replace: true }) },
]);
