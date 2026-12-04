import { configureStore } from "@reduxjs/toolkit";
import {
  useDispatch,
  useSelector,
  type TypedUseSelectorHook,
} from "react-redux";
import { apiSlice } from "./apiSlice";
import authReducer from "./authSlice";
import themeReducer from "./themeSlice";

// Configures the root Redux store with RTK Query middleware and auth/theme slices.
export const store = configureStore({
  reducer: {
    [apiSlice.reducerPath]: apiSlice.reducer,
    auth: authReducer,
    theme: themeReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(apiSlice.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Typed dispatch hook for triggering Redux actions safely.
export const useAppDispatch: () => AppDispatch = useDispatch;

// Typed selector hook for reading Redux store state safely.
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
