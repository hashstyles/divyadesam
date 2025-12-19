import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './pages/Login';
import Profile from './pages/Profile';
import TeamProfile from './pages/TeamProfile';
import Dashboard from './pages/Dashboard';
import TreasureHunt from './pages/TreasureHunt';
import GamesHub from './pages/GamesHub';
import DivineFeud from './pages/DivineFeud';
import Nishidham from './pages/Nishidham';
import DivineSpades from './pages/DivineSpades';
import AdminDashboard from './pages/AdminDashboard';
import Navigation from './components/Navigation';
import SeedData from './pages/SeedData'; // For initializing DB

function PrivateRoute({ children }) {
  const { currentUser } = useAuth();
  return currentUser ? children : <Navigate to="/login" />;
}

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <div className="full-screen">
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<Navigate to="/dna" />} />

            <Route path="/profile" element={
              <PrivateRoute><Profile /></PrivateRoute>
            } />
            <Route path="/team-profile" element={
              <PrivateRoute><TeamProfile /></PrivateRoute>
            } />
            <Route path="/dashboard" element={
              <PrivateRoute><Dashboard /></PrivateRoute>
            } />
            <Route path="/dna" element={
              <PrivateRoute><TreasureHunt /></PrivateRoute>
            } />
            <Route path="/games" element={
              <PrivateRoute><GamesHub /></PrivateRoute>
            } />
            <Route path="/games/divine-feud" element={
              <PrivateRoute><DivineFeud /></PrivateRoute>
            } />
            <Route path="/games/nishidham" element={
              <PrivateRoute><Nishidham /></PrivateRoute>
            } />
            <Route path="/games/divine-spades" element={
              <PrivateRoute><DivineSpades /></PrivateRoute>
            } />
            <Route path="/admin" element={
              <PrivateRoute><AdminDashboard /></PrivateRoute>
            } />
            <Route path="/seed" element={<SeedData />} /> {/* Internal Tool */}
          </Routes>
          <Navigation />
        </div>
      </AuthProvider>
    </Router>
  );
}