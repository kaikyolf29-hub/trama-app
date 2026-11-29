// O app de computador do Trama (etapa 4.3): uma janela com o mesmo site, empacotado. A conta é a
// mesma (o login fala com o mesmo Supabase), e os dados ficam onde já ficam: nada é guardado aqui.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("não deu para abrir o Trama");
}
