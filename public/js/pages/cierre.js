// Cierre y mejora: abre el análisis por áreas (areas.js) en su pestaña.
DW.ready.then((me) => { if (me.pageAllowed) PMAreas.montar(me, new URLSearchParams(location.hash.slice(1)).get('a') || 'cierre'); });
