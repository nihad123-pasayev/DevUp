import { addShims } from "./dartShimsCore.js";
import go_router from "./shims/go_router.dart?raw";
import provider from "./shims/provider.dart?raw";
import flutter_bloc from "./shims/flutter_bloc.dart?raw";
import flutter_riverpod from "./shims/flutter_riverpod.dart?raw";
import http from "./shims/http.dart?raw";
import http_testing from "./shims/http_testing.dart?raw";
import google_fonts from "./shims/google_fonts.dart?raw";

const SOURCES = { go_router, provider, flutter_bloc, flutter_riverpod, http, http_testing, google_fonts };

export const applyShims = (code) => addShims(code, SOURCES);
