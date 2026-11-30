import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import KiroLoading from "./KiroLoading";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ backgroundColor: "var(--color-bg-primary)", minHeight: "100vh" }}>
        <KiroLoading />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
