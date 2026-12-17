import { Route, Routes } from 'react-router-dom';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import AdminLayout from '../layouts/AdminLayout.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import AdminRoute from './AdminRoute.jsx';
import Home from '../pages/Home/Home.jsx';
import CollectionPage from '../pages/Collections/CollectionPage.jsx';
import SearchPage from '../pages/Search/SearchPage.jsx';
import ProductDetails from '../pages/ProductDetails/ProductDetails.jsx';
import Login from '../pages/Login/Login.jsx';
import Contact from '../pages/Contact/Contact.jsx';
import Account from '../pages/Account/Account.jsx';
import Cart from '../pages/Cart/Cart.jsx';
import Checkout from '../pages/Checkout/Checkout.jsx';
import OrderConfirmation from '../pages/OrderConfirmation/OrderConfirmation.jsx';
import OrderDetails from '../pages/Orders/OrderDetails.jsx';
import Wishlist from '../pages/Wishlist/Wishlist.jsx';
import NotFound from '../pages/NotFound/NotFound.jsx';
import Dashboard from '../pages/admin/Dashboard.jsx';
import Orders from '../pages/admin/Orders.jsx';
import OrderDetail from '../pages/admin/OrderDetail.jsx';
import Products from '../pages/admin/Products.jsx';
import ProductForm from '../pages/admin/ProductForm.jsx';
import Inventory from '../pages/admin/Inventory.jsx';
import Categories from '../pages/admin/Categories.jsx';
import Customers from '../pages/admin/Customers.jsx';
import CustomerDetail from '../pages/admin/CustomerDetail.jsx';
import Coupons from '../pages/admin/Coupons.jsx';
import Staff from '../pages/admin/Staff.jsx';
import Reports from '../pages/admin/Reports.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Admin / staff panel */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route
          path="orders"
          element={
            <AdminRoute permission="can_manage_orders">
              <Orders />
            </AdminRoute>
          }
        />
        <Route
          path="orders/:id"
          element={
            <AdminRoute permission="can_manage_orders">
              <OrderDetail />
            </AdminRoute>
          }
        />
        <Route
          path="products"
          element={
            <AdminRoute permission="can_manage_products">
              <Products />
            </AdminRoute>
          }
        />
        <Route
          path="products/new"
          element={
            <AdminRoute permission="can_manage_products">
              <ProductForm />
            </AdminRoute>
          }
        />
        <Route
          path="products/:id/edit"
          element={
            <AdminRoute permission="can_manage_products">
              <ProductForm />
            </AdminRoute>
          }
        />
        <Route
          path="inventory"
          element={
            <AdminRoute permission="can_manage_inventory">
              <Inventory />
            </AdminRoute>
          }
        />
        <Route path="categories" element={<Categories />} />
        <Route
          path="customers"
          element={
            <AdminRoute permission="owner">
              <Customers />
            </AdminRoute>
          }
        />
        <Route
          path="customers/:id"
          element={
            <AdminRoute permission="owner">
              <CustomerDetail />
            </AdminRoute>
          }
        />
        <Route
          path="coupons"
          element={
            <AdminRoute permission="owner">
              <Coupons />
            </AdminRoute>
          }
        />
        <Route
          path="staff"
          element={
            <AdminRoute permission="owner">
              <Staff />
            </AdminRoute>
          }
        />
        <Route
          path="reports"
          element={
            <AdminRoute permission="can_view_reports">
              <Reports />
            </AdminRoute>
          }
        />
      </Route>

      {/* Storefront */}
      <Route element={<CustomerLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/collections/:slug" element={<CollectionPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/product/:slug" element={<ProductDetails />} />
        <Route path="/login" element={<Login />} />
        <Route path="/contact" element={<Contact />} />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <Account />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cart"
          element={
            <ProtectedRoute>
              <Cart />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute>
              <Checkout />
            </ProtectedRoute>
          }
        />
        <Route
          path="/order-confirmation/:id"
          element={
            <ProtectedRoute>
              <OrderConfirmation />
            </ProtectedRoute>
          }
        />
        <Route
          path="/account/orders/:id"
          element={
            <ProtectedRoute>
              <OrderDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/wishlist"
          element={
            <ProtectedRoute>
              <Wishlist />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
