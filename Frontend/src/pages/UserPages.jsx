import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import UserLayout from "../components/UserLayout.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import AccountPage from "./AccountPage.jsx";
import MapPage from "./MapPage.jsx";
import RecommendationPage from "./RecommendationPage.jsx";

const pageComponents = {
  map: MapPage,
  recommendation: RecommendationPage,
  account: AccountPage,
};

export default function UserPages() {
  const { user } = useAuth();
  const location = useLocation();
  const [search, setSearch] = useState("");
  const section = location.pathname.split("/")[2] || "map";
  const Page = pageComponents[section];

  if (!Page) return <Navigate to="/home/map" replace />;

  return (
    <UserLayout isMapPage={section === "map"} onSearchChange={setSearch} search={search} user={user}>
      <Page search={search} setSearch={setSearch} />
    </UserLayout>
  );
}
