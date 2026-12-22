---
'@druxt-contrib/canvas': patch
---

A Canvas page listed by a view or a reference links to its path in its own language. On a site with more than one language and Druxt 0.26, the link left out the language's URL prefix, such as `/es`, and could lead to a page not found.
