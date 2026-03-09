import { onRequestGet as __api_image__filename__js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\image\\[filename].js"
import { onRequestGet as __api_image___path___js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\image\\[[path]].js"
import { onRequestDelete as __api_art_js_onRequestDelete } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\art.js"
import { onRequestGet as __api_art_js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\art.js"
import { onRequestPatch as __api_art_js_onRequestPatch } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\art.js"
import { onRequestDelete as __api_blog_js_onRequestDelete } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\blog.js"
import { onRequestGet as __api_blog_js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\blog.js"
import { onRequestPatch as __api_blog_js_onRequestPatch } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\blog.js"
import { onRequestPost as __api_blog_js_onRequestPost } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\blog.js"
import { onRequestGet as __api_commissions_js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\commissions.js"
import { onRequestPatch as __api_commissions_js_onRequestPatch } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\commissions.js"
import { onRequestPost as __api_commissions_js_onRequestPost } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\commissions.js"
import { onRequestGet as __api_queue_js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\queue.js"
import { onRequestPost as __api_upload_js_onRequestPost } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\api\\upload.js"
import { onRequestGet as __sitemap_xml_js_onRequestGet } from "C:\\Users\\Carlo\\Documents\\slogoc\\functions\\sitemap.xml.js"

export const routes = [
    {
      routePath: "/api/image/:filename",
      mountPath: "/api/image",
      method: "GET",
      middlewares: [],
      modules: [__api_image__filename__js_onRequestGet],
    },
  {
      routePath: "/api/image/:path*",
      mountPath: "/api/image",
      method: "GET",
      middlewares: [],
      modules: [__api_image___path___js_onRequestGet],
    },
  {
      routePath: "/api/art",
      mountPath: "/api",
      method: "DELETE",
      middlewares: [],
      modules: [__api_art_js_onRequestDelete],
    },
  {
      routePath: "/api/art",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_art_js_onRequestGet],
    },
  {
      routePath: "/api/art",
      mountPath: "/api",
      method: "PATCH",
      middlewares: [],
      modules: [__api_art_js_onRequestPatch],
    },
  {
      routePath: "/api/blog",
      mountPath: "/api",
      method: "DELETE",
      middlewares: [],
      modules: [__api_blog_js_onRequestDelete],
    },
  {
      routePath: "/api/blog",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_blog_js_onRequestGet],
    },
  {
      routePath: "/api/blog",
      mountPath: "/api",
      method: "PATCH",
      middlewares: [],
      modules: [__api_blog_js_onRequestPatch],
    },
  {
      routePath: "/api/blog",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_blog_js_onRequestPost],
    },
  {
      routePath: "/api/commissions",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_commissions_js_onRequestGet],
    },
  {
      routePath: "/api/commissions",
      mountPath: "/api",
      method: "PATCH",
      middlewares: [],
      modules: [__api_commissions_js_onRequestPatch],
    },
  {
      routePath: "/api/commissions",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_commissions_js_onRequestPost],
    },
  {
      routePath: "/api/queue",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_queue_js_onRequestGet],
    },
  {
      routePath: "/api/upload",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_upload_js_onRequestPost],
    },
  {
      routePath: "/sitemap.xml",
      mountPath: "/",
      method: "GET",
      middlewares: [],
      modules: [__sitemap_xml_js_onRequestGet],
    },
  ]