import React from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import notificationsReducer from "./store/notificationsSlice";
import NotificationCenter from "./components/NotificationCenter";

const store = configureStore({ reducer: { notifications: notificationsReducer } });

export default function App() {
  return (
    <Provider store={store}>
      <main>
        <NotificationCenter />
      </main>
    </Provider>
  );
}
