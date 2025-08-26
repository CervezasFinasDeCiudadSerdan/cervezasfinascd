// === DATOS INICIALES ===
let users = [
  { username: "admin1", password: "admin123", role: "admin" },
  { username: "chofer1", password: "1234", role: "chofer" },
  { username: "chofer2", password: "1234", role: "chofer" }
];

let clientes = [];
let rutasLista = ["Ruta Norte", "Ruta Sur", "Ruta Centro"];
let mapDriver = null;
let markers = [];

// === CARGA INICIAL ===
document.addEventListener("DOMContentLoaded", function () {
  loadFromLocalStorage();
  if (document.getElementById("driverMap")) {
    initDriverMap();
  }
  loadRutasSelects();
  loadChoferesSelect();
  loadClientesSelect();

  // ✅ Asignar evento de submit al formulario de cliente
  const clientForm = document.getElementById("clientForm");
  if (clientForm) {
    clientForm.addEventListener("submit", handleClientSubmit);
  } else {
    console.error("❌ Formulario 'clientForm' no encontrado en el DOM");
  }

  // ✅ Asignar evento de submit al formulario de usuario
  const userForm = document.getElementById("userForm");
  if (userForm) {
    userForm.addEventListener("submit", handleUserSubmit);
  } else {
    console.error("❌ Formulario 'userForm' no encontrado en el DOM");
  }
});

// === MANEJADOR DE ENVÍO DE CLIENTE ===
function handleClientSubmit(e) {
  e.preventDefault();

  const id = document.getElementById("editClientId").value || Date.now().toString();
  const nombre = document.getElementById("nombre").value.trim();
  const idCliente = document.getElementById("idCliente").value.trim();
  const negocio = document.getElementById("negocio").value.trim();
  const poblacion = document.getElementById("poblacion").value.trim();
  const direccion = document.getElementById("direccion").value.trim();
  const lat = document.getElementById("lat").value.trim();
  const lng = document.getElementById("lng").value.trim();

  // Validación de campos obligatorios
  if (!nombre || !idCliente || !negocio || !direccion || !lat || !lng) {
    alert("Por favor, completa todos los campos obligatorios.");
    return;
  }

  // Validación de coordenadas
  if (isNaN(parseFloat(lat)) || isNaN(parseFloat(lng))) {
    alert("Las coordenadas deben ser números válidos.");
    return;
  }

  const data = {
    id,
    nombre,
    idCliente,
    negocio,
    poblacion,
    direccion,
    lat,
    lng,
    rutaAsignada: "",
    choferAsignado: "",
    imagenUrl: ""
  };

  const fileInput = document.getElementById("imagen");
  const file = fileInput.files[0];

  if (file) {
    const reader = new FileReader();
    reader.onload = function (e) {
      data.imagenUrl = e.target.result;
      saveClient(data);
    };
    reader.readAsDataURL(file);
  } else {
    saveClient(data);
  }
}

// === GUARDAR CLIENTE ===
function saveClient(data) {
  const index = clientes.findIndex(c => c.id === data.id);
  if (index > -1) {
    clientes[index] = data;
  } else {
    clientes.push(data);
  }

  closeModal();
  loadClients();
  loadClientesSelect();
  saveToLocalStorage();
  alert("✅ Cliente guardado correctamente.");
}

// === INICIO DE SESIÓN ===
function login() {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value.trim();
  const error = document.getElementById("loginError");
  error.textContent = "";

  if (!username || !password) {
    error.textContent = "Por favor, completa ambos campos.";
    return;
  }

  const user = users.find(u => u.username === username && u.password === password);
  if (user) {
    localStorage.setItem("currentUser", JSON.stringify(user));
    document.getElementById("loginScreen").classList.remove("active");

    if (user.role === "admin") {
      document.getElementById("adminPanel").classList.add("active");
      initAdmin();
    } else {
      document.getElementById("driverPanel").classList.add("active");
      loadDriverRoute();
    }
  } else {
    error.textContent = "Usuario o contraseña incorrectos.";
  }
}

function logout() {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("loginScreen").classList.add("active");
  localStorage.removeItem("currentUser");
}

// === MAPA (Leaflet) ===
function initDriverMap() {
  if (typeof L === "undefined") {
    setTimeout(initDriverMap, 500);
    return;
  }
  const initialLat = 19.4326;
  const initialLng = -99.1332;

  mapDriver = L.map('driverMap').setView([initialLat, initialLng], 12);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(mapDriver);
}

// === CARGAR RUTA DEL CHOFER ===
function loadDriverRoute() {
  if (!mapDriver) {
    setTimeout(loadDriverRoute, 300);
    return;
  }

  // Limpiar marcadores
  if (markers && markers.length > 0) {
    markers.forEach(m => mapDriver.removeLayer(m));
  }
  markers = [];

  const day = document.getElementById("driverDaySelect").value;
  const user = JSON.parse(localStorage.getItem("currentUser"));
  if (!user) return;

  const container = document.getElementById("driverClientList");
  container.innerHTML = "";

  const pedidos = clientes.filter(c => 
    c.diaEntrega === day && c.choferAsignado?.trim() === user.username.trim()
  );

  const activos = pedidos.filter(c => c.estadoEntrega !== 'entregado' && c.estadoEntrega !== 'rechazado');

  // Contador
  const total = pedidos.length;
  const completados = pedidos.filter(c => c.estadoEntrega === 'entregado').length;
  const rechazados = pedidos.filter(c => c.estadoEntrega === 'rechazado').length;

  const contadorDiv = document.createElement("div");
  contadorDiv.className = "contador-ruta";
  contadorDiv.innerHTML = `
    <strong>📋 Resumen de Ruta</strong><br>
    ✅ Entregados: ${completados} | ❌ Rechazados: ${rechazados} | ⏳ Pendientes: ${activos.length}<br>
    <small>Total: ${total} pedidos</small>
  `;
  container.appendChild(contadorDiv);

  if (activos.length === 0) {
    container.innerHTML += `
      <p style="text-align:center; padding:20px;">🎉 ¡Has completado todos los pedidos!</p>
    `;
    mapDriver.setView([19.4326, -99.1332], 10);
    return;
  }

  // Ordenar por cercanía
  const primero = activos[0];
  const startLat = parseFloat(primero.lat);
  const startLng = parseFloat(primero.lng);

  activos.sort((a, b) => {
    const distA = Math.pow(parseFloat(a.lat) - startLat, 2) + Math.pow(parseFloat(a.lng) - startLng, 2);
    const distB = Math.pow(parseFloat(b.lat) - startLat, 2) + Math.pow(parseFloat(b.lng) - startLng, 2);
    return distA - distB;
  });

  const bounds = [];
  activos.forEach((cliente, index) => {
    const div = document.createElement("div");
    div.className = "client-card";

    const estado = cliente.estadoEntrega || 'pendiente';
    let estadoTexto, estadoColor;
    switch (estado) {
      case 'entregado':
        estadoTexto = '✅ Entregado';
        estadoColor = '#4caf50';
        break;
      case 'rechazado':
        estadoTexto = '❌ Rechazado';
        estadoColor = '#f44336';
        break;
      default:
        estadoTexto = '⭕ Pendiente';
        estadoColor = '#ff9800';
    }

    // Mostrar imagen del negocio
    const imagenHtml = cliente.imagenUrl 
      ? `<img src="${cliente.imagenUrl}" alt="Negocio" class="cliente-imagen">` 
      : '<div class="cliente-imagen" style="background:#ddd; display:flex; align-items:center; justify-content:center; color:#666;">📷</div>';

    div.innerHTML = `
      <div class="cliente-info">
        ${imagenHtml}
        <div class="cliente-datos">
          <strong style="color:#4caf50;">${index + 1}. ${cliente.nombre}</strong>
          <p><strong>Negocio:</strong> ${cliente.negocio}</p>
          <p><strong>Dirección:</strong> ${cliente.direccion}</p>
          <p><strong>Producto:</strong> ${cliente.productoDia || 'No especificado'}</p>
          <div class="estado-entrega">
            <select onchange="cambiarEstado('${cliente.id}', '${day}', this.value)" class="select-estado">
              <option value="pendiente" ${estado === 'pendiente' ? 'selected' : ''}>⭕ Pendiente</option>
              <option value="entregado" ${estado === 'entregado' ? 'selected' : ''}>✅ Entregado</option>
              <option value="rechazado" ${estado === 'rechazado' ? 'selected' : ''}>❌ Rechazado</option>
            </select>
            <a href="https://www.google.com/maps/dir/?api=1&destination=${cliente.lat},${cliente.lng}" 
               target="_blank" class="btn-navegar">🧭 Navegar</a>
          </div>
        </div>
      </div>
    `;
    container.appendChild(div);

    const lat = parseFloat(cliente.lat);
    const lng = parseFloat(cliente.lng);
    if (!isNaN(lat) && !isNaN(lng)) {
      const marker = L.marker([lat, lng]).addTo(mapDriver)
        .bindPopup(`
          <b>${index + 1}. ${cliente.nombre}</b><br>
          <small>${cliente.negocio}</small><br>
          <small>${cliente.direccion}</small><br>
          <strong>📦 ${cliente.productoDia || 'Sin producto'}</strong><br>
          <strong style="color:${estadoColor};">${estadoTexto}</strong><br>
          <a href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}" 
             target="_blank" style="color:#1565c0; font-size:14px; text-decoration:underline;">
             🛰️ Navegar a destino
          </a>
        `);
      markers.push(marker);
      bounds.push([lat, lng]);
    }
  });

  if (bounds.length > 0) {
    mapDriver.fitBounds(bounds, { padding: [50, 50] });
  } else {
    mapDriver.setView([19.4326, -99.1332], 10);
  }
}

// === CAMBIAR ESTADO ===
function cambiarEstado(clienteId, dia, estado) {
  const cliente = clientes.find(c => c.id === clienteId);
  if (cliente) {
    cliente.estadoEntrega = estado;
    saveToLocalStorage();
    loadDriverRoute();
  }
}

// === PANEL ADMIN ===
function initAdmin() {
  loadClients();
  loadUsers();
  loadRutas();
  loadPlanning();
  setupTabs();
}

function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });
}

// === CLIENTES ===
function loadClients() {
  loadRutasSelects();
  filtrarPorRuta();
}

function filtrarPorRuta() {
  const ruta = document.getElementById("filtroRuta").value;
  const search = document.getElementById("searchCliente").value.toLowerCase();
  const container = document.getElementById("clientesList");
  container.innerHTML = "";

  let filtrados = clientes;

  if (ruta) filtrados = filtrados.filter(c => c.rutaAsignada === ruta);
  if (search) filtrados = filtrados.filter(c => c.nombre.toLowerCase().includes(search) || c.idCliente.toLowerCase().includes(search));

  if (filtrados.length === 0) {
    container.innerHTML = "<p>No se encontraron clientes.</p>";
    return;
  }

  filtrados.forEach(c => {
    const div = document.createElement("div");
    div.className = "client-card";

    const imagenHtml = c.imagenUrl 
      ? `<img src="${c.imagenUrl}" alt="Negocio" style="max-width:80px; max-height:80px; border-radius:8px; margin-right:10px;">` 
      : '';

    div.innerHTML = `
      <div style="display:flex; gap:15px; align-items:flex-start;">
        ${imagenHtml}
        <div>
          <h4>${c.nombre}</h4>
          <p><strong>ID:</strong> ${c.idCliente}</p>
          <p><strong>Negocio:</strong> ${c.negocio}</p>
          <p><strong>Dirección:</strong> ${c.direccion}</p>
          <p><strong>Ruta:</strong> ${c.rutaAsignada || 'No asignada'}</p>
          <p><strong>Chofer:</strong> ${c.choferAsignado || 'Sin asignar'}</p>
          <div class="client-actions">
            <button class="btn-edit" onclick="editClient('${c.id}')">Editar</button>
            <button class="btn-delete" onclick="deleteClient('${c.id}')">Eliminar</button>
          </div>
        </div>
      </div>
    `;
    container.appendChild(div);
  });
}

function buscarClientes() {
  filtrarPorRuta();
}

// === SELECTS ===
function loadRutasSelects() {
  const selects = ["rutaAsignada", "planRuta", "filtroRuta", "filtroRutaPlan"].map(id => document.getElementById(id)).filter(Boolean);
  selects.forEach(select => {
    const current = select.value;
    select.innerHTML = "";
    if (["rutaAsignada", "planRuta", "filtroRuta", "filtroRutaPlan"].includes(select.id)) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = select.id.includes("Plan") ? "Todas las rutas" : "Seleccionar ruta";
      select.appendChild(opt);
    }
    rutasLista.forEach(ruta => {
      const opt = document.createElement("option");
      opt.value = ruta;
      opt.textContent = ruta;
      select.appendChild(opt);
    });
    select.value = current || "";
  });
}

function loadChoferesSelect() {
  const select = document.getElementById("planChofer");
  const filtro = document.getElementById("filtroChoferPlan");
  if (select) {
    const current = select.value;
    select.innerHTML = "";
    users.filter(u => u.role === "chofer").forEach(u => {
      const opt = document.createElement("option");
      opt.value = u.username;
      opt.textContent = u.username;
      select.appendChild(opt);
    });
    select.value = current || "";
  }
  if (filtro) {
    const current = filtro.value;
    filtro.innerHTML = '<option value="">Todos los choferes</option>';
    users.filter(u => u.role === "chofer").forEach(u => {
      const opt = document.createElement("option");
      opt.value = u.username;
      opt.textContent = u.username;
      filtro.appendChild(opt);
    });
    filtro.value = current || "";
  }
}

function loadClientesSelect() {
  const select = document.getElementById("planCliente");
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">Seleccionar cliente</option>';
  clientes.forEach(c => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = `${c.nombre} (${c.negocio})`;
    select.appendChild(opt);
  });
  select.value = current || "";
}

// === USUARIOS ===
function loadUsers() {
  const container = document.getElementById("usuariosList");
  container.innerHTML = "";

  users
    .filter(u => u.role === "chofer")
    .forEach(u => {
      const div = document.createElement("div");
      div.className = "client-card";
      div.innerHTML = `
        <h4>${u.username}</h4>
        <p><strong>Rol:</strong> ${u.role}</p>
        <div class="client-actions">
          <button class="btn-edit" onclick="editUser('${u.username}')">Editar</button>
          <button class="btn-delete" onclick="deleteUser('${u.username}')">Eliminar</button>
        </div>
      `;
      container.appendChild(div);
    });
}

function openUserModal(editUser = null) {
  const modal = document.getElementById("userModal");
  document.getElementById("userModalTitle").textContent = editUser ? "Editar Usuario" : "Añadir Usuario";
  document.getElementById("editUserId").value = editUser || "";
  document.getElementById("userForm").reset();

  if (editUser) {
    const u = users.find(user => user.username === editUser);
    if (u) {
      document.getElementById("usernameUser").value = u.username;
      document.getElementById("passwordUser").value = u.password;
      document.getElementById("roleUser").value = u.role;
    }
  }

  modal.style.display = "block";
}

// ✅ MANEJADOR DE ENVÍO DE USUARIO (CORREGIDO)
function handleUserSubmit(e) {
  e.preventDefault();

  const username = document.getElementById("usernameUser").value.trim();
  const password = document.getElementById("passwordUser").value.trim();
  const role = document.getElementById("roleUser").value;
  const editId = document.getElementById("editUserId").value;

  if (!username || !password) {
    alert("Por favor, completa todos los campos.");
    return;
  }

  if (editId) {
    // Editar
    const index = users.findIndex(u => u.username === editId);
    if (index > -1) {
      users[index] = { username, password, role };
    }
  } else {
    // Nuevo
    users.push({ username, password, role });
  }

  closeUserModal();
  loadUsers();
  loadChoferesSelect();
  saveToLocalStorage();
  alert("✅ Usuario guardado correctamente.");
}

function closeUserModal() {
  document.getElementById("userModal").style.display = "none";
}

function editUser(username) {
  openUserModal(username);
}

function deleteUser(username) {
  if (users.length <= 1) {
    alert("Debe haber al menos un usuario.");
    return;
  }

  if (confirm(`¿Eliminar al usuario "${username}"?`)) {
    users = users.filter(u => u.username !== username);
    loadUsers();
    loadChoferesSelect();
    saveToLocalStorage();
    alert("✅ Usuario eliminado.");
  }
}

// === RUTAS ===
function loadRutas() {
  const container = document.getElementById("listaRutas");
  container.innerHTML = "";
  rutasLista.forEach(ruta => {
    const li = document.createElement("li");
    li.innerHTML = `${ruta} <button class="btn-delete" onclick="eliminarRuta('${ruta}')">Eliminar</button>`;
    container.appendChild(li);
  });
  loadRutasSelects();
}

function agregarRuta() {
  const nombre = document.getElementById("nuevaRuta").value.trim();
  if (!nombre) {
    alert("Escribe un nombre.");
    return;
  }
  if (rutasLista.includes(nombre)) {
    alert("Ya existe esa ruta.");
    return;
  }
  rutasLista.push(nombre);
  document.getElementById("nuevaRuta").value = "";
  loadRutas();
  saveToLocalStorage();
}

function eliminarRuta(nombre) {
  if (confirm(`¿Eliminar la ruta "${nombre}"?`)) {
    rutasLista = rutasLista.filter(r => r !== nombre);
    clientes.forEach(c => { if (c.rutaAsignada === nombre) c.rutaAsignada = ""; });
    loadRutas();
    loadClients();
    saveToLocalStorage();
  }
}

// === PLANIFICACIÓN ===
function loadPlanning() {
  const container = document.getElementById("planificacionResumen");
  container.innerHTML = "";

  const filtroRuta = document.getElementById("filtroRutaPlan").value;
  const filtroChofer = document.getElementById("filtroChoferPlan").value;

  let pedidos = clientes.filter(c => c.diaEntrega);

  if (filtroRuta) pedidos = pedidos.filter(c => c.rutaAsignada === filtroRuta);
  if (filtroChofer) pedidos = pedidos.filter(c => c.choferAsignado === filtroChofer);

  if (pedidos.length === 0) {
    container.innerHTML = "<p>No hay pedidos con esos filtros.</p>";
    return;
  }

  pedidos.forEach(c => {
    const div = document.createElement("div");
    div.className = "plan-item";
    div.innerHTML = `
      <h4>${c.nombre} (${c.negocio})</h4>
      <p><strong>ID:</strong> ${c.idCliente}</p>
      <p><strong>Ruta:</strong> ${c.rutaAsignada || 'No asignada'}</p>
      <p><strong>Chofer:</strong> ${c.choferAsignado || 'Sin asignar'}</p>
      <p><strong>Día:</strong> ${c.diaEntrega}</p>
      <p><strong>Producto:</strong> ${c.productoDia || 'No especificado'}</p>
      <div class="client-actions">
        <button class="btn-edit" onclick="editarPedido('${c.id}')">Editar</button>
        <button class="btn-delete" onclick="deletePedido('${c.id}')">Eliminar</button>
      </div>
    `;
    container.appendChild(div);
  });
}

function editarPedido(id) {
  const c = clientes.find(c => c.id === id);
  if (!c) return;
  document.getElementById("editPlanId").value = c.id;
  document.getElementById("planCliente").value = c.id;
  document.getElementById("planRuta").value = c.rutaAsignada || "";
  document.getElementById("planChofer").value = c.choferAsignado || "";
  document.getElementById("planDia").value = c.diaEntrega || "lunes";
  document.getElementById("planProducto").value = c.productoDia || "";
  document.getElementById("btnAsignar").style.display = "none";
  document.getElementById("btnEditar").style.display = "inline-block";
}

function cancelarEdicion() {
  document.getElementById("editPlanId").value = "";
  document.getElementById("clientForm").reset();
  document.getElementById("btnAsignar").style.display = "inline-block";
  document.getElementById("btnEditar").style.display = "none";
}

function asignarPedido() {
  const editId = document.getElementById("editPlanId").value;
  const clienteId = document.getElementById("planCliente").value;
  const ruta = document.getElementById("planRuta").value;
  const chofer = document.getElementById("planChofer").value;
  const dia = document.getElementById("planDia").value;
  const producto = document.getElementById("planProducto").value.trim();

  if (!clienteId || !ruta || !chofer || !dia || !producto) {
    alert("Completa todos los campos.");
    return;
  }

  const cliente = clientes.find(c => c.id === clienteId);
  if (cliente) {
    cliente.rutaAsignada = ruta;
    cliente.choferAsignado = chofer.trim();
    cliente.diaEntrega = dia;
    cliente.productoDia = producto;

    if (editId) {
      cancelarEdicion();
      alert("✅ Pedido actualizado.");
    } else {
      alert("✅ Pedido asignado.");
    }

    saveToLocalStorage();
    loadClients();
    loadPlanning();
  }
}

function deletePedido(id) {
  if (confirm("¿Eliminar este pedido?")) {
    const c = clientes.find(c => c.id === id);
    if (c) {
      c.rutaAsignada = "";
      c.choferAsignado = "";
      c.diaEntrega = "";
      c.productoDia = "";
      saveToLocalStorage();
      loadPlanning();
    }
  }
}

// === BUSCAR DIRECCIÓN ===
function buscarEnMapa() {
  const direccion = document.getElementById("buscarDireccion").value;
  if (!direccion) {
    alert("Escribe una dirección.");
    return;
  }
  fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(direccion)}`)
    .then(res => res.json())
    .then(data => {
      if (data && data.length > 0) {
        const lat = data[0].lat;
        const lng = data[0].lon;
        document.getElementById("lat").value = lat;
        document.getElementById("lng").value = lng;
        alert("Coordenadas encontradas.");
        if (mapDriver) {
          mapDriver.setView([lat, lng], 15);
          L.marker([lat, lng]).addTo(mapDriver).bindPopup("📍 " + direccion).openPopup();
        }
      } else {
        alert("No se encontró la dirección.");
      }
    })
    .catch(() => alert("Error al buscar."));
}

// === MODAL CLIENTE ===
function openClientModal(editId = null) {
  document.getElementById("clientModalTitle").textContent = editId ? "Editar Cliente" : "Añadir Cliente";
  document.getElementById("editClientId").value = editId || "";
  document.getElementById("clientForm").reset();
  document.getElementById("previewImagen").innerHTML = "";

  loadRutasSelects();
  loadChoferesSelect();

  if (editId) {
    const c = clientes.find(c => c.id === editId);
    if (c) {
      document.getElementById("nombre").value = c.nombre;
      document.getElementById("idCliente").value = c.idCliente;
      document.getElementById("negocio").value = c.negocio;
      document.getElementById("poblacion").value = c.poblacion;
      document.getElementById("direccion").value = c.direccion;
      document.getElementById("lat").value = c.lat;
      document.getElementById("lng").value = c.lng;
      if (c.imagenUrl) {
        document.getElementById("previewImagen").innerHTML = `<img src="${c.imagenUrl}" alt="Vista previa">`;
      }
    }
  }

  document.getElementById("clientModal").style.display = "block";
}

function closeModal() {
  document.getElementById("clientModal").style.display = "none";
}

function editClient(id) {
  openClientModal(id);
}

function deleteClient(id) {
  if (confirm("¿Eliminar cliente?")) {
    clientes = clientes.filter(c => c.id !== id);
    loadClients();
    loadClientesSelect();
    saveToLocalStorage();
  }
}

// === PERSISTENCIA ===
function saveToLocalStorage() {
  try {
    localStorage.setItem("reparto_clientes", JSON.stringify(clientes));
    localStorage.setItem("reparto_users", JSON.stringify(users));
    localStorage.setItem("reparto_rutas_lista", JSON.stringify(rutasLista));
  } catch (e) {
    console.warn("No se pudo guardar", e);
  }
}

function loadFromLocalStorage() {
  try {
    const savedClientes = localStorage.getItem("reparto_clientes");
    const savedUsers = localStorage.getItem("reparto_users");
    const savedRutas = localStorage.getItem("reparto_rutas_lista");

    if (savedClientes) clientes = JSON.parse(savedClientes);
    if (savedUsers) users = JSON.parse(savedUsers);
    if (savedRutas) rutasLista = JSON.parse(savedRutas);
  } catch (e) {
    console.warn("Error al cargar", e);
  }
}

// Cerrar modales
window.onclick = function (e) {
  if (e.target.classList.contains("modal")) {
    e.target.style.display = "none";
  }
};

// Guardar al salir
window.addEventListener("beforeunload", saveToLocalStorage);