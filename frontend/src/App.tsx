import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./hooks/useAuth";
import { KiroCostumeProvider } from "./hooks/useKiroCostume";
import { ThemeProvider } from "./hooks/useTheme";
import { AppConfigProvider, useAppConfig } from "./hooks/useAppConfig";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import JoinHousehold from "./pages/JoinHousehold";
import Dashboard from "./pages/Dashboard";
import Items from "./pages/Items";
import AddItemChoice from "./pages/AddItemChoice";
import ScanReceipt from "./pages/ScanReceipt";
import ItemForm from "./pages/ItemForm";
import Categories from "./pages/Categories";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import Family from "./pages/Family";
import ShoppingList from "./pages/ShoppingList";
import DisasterSettings from "./pages/DisasterSettings";
import Sufficiency from "./pages/Sufficiency";
import Checklist from "./pages/Checklist";
import Expenses from "./pages/Expenses";
import Deals from "./pages/Deals";
import HandoffNotice from "./components/HandoffNotice";
import QrScanner from "./pages/QrScanner";
import Approvals from "./pages/Approvals";
import NotFound from "./pages/NotFound";
import { ToastProvider } from "./components/Toast";
import { LanguageProvider } from "./i18n";

/** 画面のルート。アプリ固有の画面は、config の機能フラグが有効なときだけ登録する */
function AppRoutes() {
  const { features } = useAppConfig();
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/join" element={<JoinHousehold />} />
      {/* どの画面にも当てはまらないパス（このアプリで無効な機能の画面を含む）。ログイン前でも見られる */}
      <Route path="*" element={<NotFound />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="/items" element={<Items />} />
          <Route path="/items/new" element={<AddItemChoice />} />
          <Route path="/items/scan" element={<ScanReceipt />} />
          <Route path="/items/new/manual" element={<ItemForm />} />
          <Route path="/items/:id/edit" element={<ItemForm />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/shopping" element={<ShoppingList />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/family" element={<Family />} />
          <Route path="/family/scan" element={<QrScanner />} />
          {features.personCalculation && (
            <>
              <Route path="/disaster/settings" element={<DisasterSettings />} />
              <Route path="/disaster/sufficiency" element={<Sufficiency />} />
            </>
          )}
          {features.checklist && <Route path="/disaster/checklist" element={<Checklist />} />}
          {features.costTracking && <Route path="/expenses" element={<Expenses />} />}
          {features.dealLinks && <Route path="/deals" element={<Deals />} />}
          {features.purchaseApproval && <Route path="/approvals" element={<Approvals />} />}
        </Route>
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppConfigProvider>
          <AuthProvider>
            <KiroCostumeProvider>
              <ToastProvider>
                <BrowserRouter>
                  <AppRoutes />
                  <HandoffNotice />
                </BrowserRouter>
              </ToastProvider>
            </KiroCostumeProvider>
          </AuthProvider>
        </AppConfigProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
