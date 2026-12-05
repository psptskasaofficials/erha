# Template Halaman Produk KITAPANDU

Semua produk menggunakan satu template publik dinamis di `produk.html`, dibedakan oleh `slug` melalui `/produk?slug=<slug>`. Produk tetap memiliki konten, galeri, status, dan halaman tersendiri.

## Susunan konten

```json
{
  "sections": [
    { "type": "hero", "title": "Judul pengantar", "description": "Penjelasan utama produk." },
    { "type": "features", "title": "Keunggulan", "items": ["Poin satu", "Poin dua"] },
    { "type": "gallery", "title": "Galeri", "items": [
      { "src": "https://example.com/foto.jpg", "alt": "Deskripsi foto", "caption": "Keterangan foto" }
    ]}
  ]
}
```

- Hero, keunggulan, dan galeri disunting dari Editor Produk.
- Foto memakai URL HTTPS atau aset lokal di folder `img/`; maksimal 12 foto.
- Produk baru tersimpan sebagai Draft dan tidak tampil pada menu publik sampai diterbitkan.
- Mengedit produk yang sudah tayang menyimpan perubahan pada `draft_sections`; konten publik tidak berubah sampai tombol **Terapkan perubahan** dipilih.
- Endpoint publik hanya mengirim `sections`, bukan `draft_sections`.
- Template tidak mengubah formulir pendaftaran PANDU TKA, paket, maupun fungsi backend PANDU TKA.


## Harga dan pemesanan

- Setiap produk dapat memiliki maksimal 10 pilihan harga/paket pada section `pricing`.
- Setiap pilihan menampilkan nama, harga, keterangan, dan tombol **Pesan via WhatsApp**.
- Pesan otomatis memuat nama produk, nama paket, dan harga; nomor WhatsApp mengikuti nomor kontak resmi yang digunakan pada halaman utama KITAPANDU.
- Navigasi produk memiliki tautan **Harga** dan **Pesan**.
