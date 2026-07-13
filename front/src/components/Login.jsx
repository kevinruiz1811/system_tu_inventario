import React, { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  CssBaseline,
  TextField,
  Box,
  Typography,
  Container,
  createTheme,
  ThemeProvider,
  CircularProgress,
  InputAdornment,
  IconButton,
} from "@mui/material";
import Swal from "sweetalert2";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import logo from "../assets/SurtiHogar.png";
import { api, setAuth, extractValidationMessage } from "../utils/api";

function Copyright(props) {
  return (
    <Typography
      variant="body2"
      color="text.secondary"
      align="center"
      {...props}
    >
      {"TuInventario · "} {new Date().getFullYear()}
    </Typography>
  );
}

const defaultTheme = createTheme();

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleClickShowPassword = () => setShowPassword((prev) => !prev);

  const handleLogin = useCallback(async () => {
    if (!username || !password) {
      setError("Todos los campos son obligatorios.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await api.login(username, password);
      // res = { token, user: { id, name, username, email, rol } }
      const user = res?.user || {};
      const stored = {
        id: user.id,
        user_first_name: user.name || user.username || "",
        user_last_name: "",
        email: user.email,
        username: user.username,
        rol: user.rol,
      };
      setAuth(res.token, stored);
      navigate("/home", { replace: true });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "No se pudo iniciar sesión",
        text: extractValidationMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [username, password, navigate]);

  const handleKeyDownEnter = useCallback(
    (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleLogin();
      }
    },
    [handleLogin],
  );

  return (
    <ThemeProvider theme={defaultTheme}>
      <Container
        component="main"
        maxWidth="xs"
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CssBaseline />
        <Box
          sx={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            boxShadow: "0px 0px 10px rgba(0, 0, 0, 0.1)",
            p: 2,
            borderRadius: "10px",
            backgroundColor: "#fff",
          }}
        >
          <Box>
            <img
              src={logo}
              alt="Logo"
              style={{ width: "150px", height: "150px" }}
            />
          </Box>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 600 }}>
            TuInventario
          </Typography>
          <Typography variant="body2" color="text.secondary" align="center">
            Acceso al sistema
          </Typography>
          {/* Sin <form>: evita POST/GET reales al servidor (p. ej. 405 en Vercel). */}
          <Box component="div" sx={{ mt: 1, width: "100%" }}>
            <TextField
              margin="normal"
              required
              fullWidth
              id="username"
              label="Usuario"
              name="username"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={handleKeyDownEnter}
            />
            <TextField
              margin="normal"
              required
              fullWidth
              name="password"
              label="Contraseña"
              type={showPassword ? "text" : "password"}
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={handleKeyDownEnter}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      type="button"
                      aria-label="toggle password visibility"
                      onClick={handleClickShowPassword}
                      edge="end"
                    >
                      {showPassword ? <Visibility /> : <VisibilityOff />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            {error && <Typography color="error">{error}</Typography>}

            <Button
              type="button"
              fullWidth
              variant="contained"
              sx={{ mt: 3, mb: 2 }}
              disabled={loading}
              onClick={handleLogin}
            >
              {loading ? <CircularProgress size={24} /> : "Ingresar"}
            </Button>
            <Copyright />
            <Typography
              variant="caption"
              color="text.secondary"
              align="center"
              display="block"
              sx={{ mt: 1 }}
            >
              <a href="/privacidad" style={{ color: "inherit" }}>
                Política de privacidad
              </a>
              {"  ·  "}
              <a href="/terminos" style={{ color: "inherit" }}>
                Términos y condiciones
              </a>
            </Typography>
          </Box>
        </Box>
      </Container>
    </ThemeProvider>
  );
}
