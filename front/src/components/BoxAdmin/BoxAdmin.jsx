import React, { useState } from "react";
import { Box, Toolbar, useTheme, useMediaQuery } from "@mui/material";
import Sidebar from "../Layout/Sidebar";
import Navbar from "../Layout/Navbar";

export default function BoxAdmin({ content }) {
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        isSmallScreen={isSmallScreen}
      />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
        }}
      >
        <Navbar
          onMenuClick={() => setMobileOpen(true)}
          isSmallScreen={isSmallScreen}
        />
        <Toolbar />
        <Box>{content}</Box>
      </Box>
    </Box>
  );
}
