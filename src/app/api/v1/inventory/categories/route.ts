export const dynamic = 'force-dynamic'
export const revalidate = 0

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET() {
  try {
    const categories = await prisma.inventoryCategory.findMany({
      include: {
        items: {
          select: { id: true, quantity: true, purchase_price: true }
        }
      },
      orderBy: { name: 'asc' }
    })

    const enriched = categories.map(cat => ({
      id: cat.id,
      name: cat.name,
      description: cat.description,
      color: cat.color,
      items_count: cat.items.length,
      total_quantity: cat.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
      total_value: cat.items.reduce((sum, i) => sum + ((Number(i.quantity) || 0) * (Number(i.purchase_price) || 0)), 0)
    }))

    return NextResponse.json({
      success: true,
      data: enriched
    })
  } catch (error: any) {
    console.error('List inventory categories error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, description, color = '#0091EA' } = body

    if (!name || !name.trim()) {
      return NextResponse.json({ success: false, error: 'Category name is required.' }, { status: 400 })
    }

    const newCategory = await prisma.inventoryCategory.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        color
      }
    })

    return NextResponse.json({
      success: true,
      message: `Category '${newCategory.name}' created successfully.`,
      data: newCategory
    })
  } catch (error: any) {
    console.error('Create category error:', error)
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
