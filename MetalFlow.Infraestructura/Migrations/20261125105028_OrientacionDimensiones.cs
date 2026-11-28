using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MetalFlow.Infraestructura.Migrations
{
    /// <inheritdoc />
    public partial class OrientacionDimensiones : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Los ítems registrados antes de la convención pueden figurar con el
            // ancho mayor que el largo. Se reorientan antes de crear la restricción,
            // que en otro caso fracasaría sobre ellos. En SQL Server, las asignaciones
            // de un mismo UPDATE emplean los valores previos de la fila, de modo que
            // la sentencia intercambia ambas columnas.
            migrationBuilder.Sql(
                "UPDATE ITEM_INVENTARIO SET LargoMm = AnchoMm, AnchoMm = LargoMm " +
                "WHERE LargoMm < AnchoMm;");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ITEM_ORIENTACION",
                table: "ITEM_INVENTARIO",
                sql: "[LargoMm] >= [AnchoMm]");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_ITEM_ORIENTACION",
                table: "ITEM_INVENTARIO");
        }
    }
}
